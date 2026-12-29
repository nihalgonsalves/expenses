import { codecovVitePlugin } from "@codecov/vite-plugin";
import { sentryTanstackStart } from "@sentry/tanstackstart-react/vite";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { jotaiPlugin } from "jotai-rolldown";
import { nitro } from "nitro/vite";
import { visualizer } from "rollup-plugin-visualizer";
import { defineConfig, type ViteDevServer } from "vite";
import IstanbulPlugin from "vite-plugin-istanbul";
import { z } from "zod";

import { jsonCodec } from "@nihalgonsalves/expenses-shared/zod";

// We only need this for Vite's native loader, nowhere else
// @ts-expect-error An import path can only end with a .ts extension when allowImportingTsExtensions is enabled.
import { generateSw } from "./bin/generate-sw.ts";
// @ts-expect-error An import path can only end with a .ts extension when allowImportingTsExtensions is enabled.
import { trustedTypesPlugin } from "./bin/trusted-types-plugin.ts";
// @ts-expect-error An import path can only end with a .ts extension when allowImportingTsExtensions is enabled.
import { SERVICE_WORKER_CSP } from "./src/csp.ts";

const trustedHosts = jsonCodec(z.array(z.url()))
  .parse(process.env["TRUSTED_ORIGINS"] || "[]")
  .map((url) => new URL(url).hostname);

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  build: {
    target: "es2025",
    sourcemap: true,
    rolldownOptions: {
      checks: {
        // Suppress `"use client"` etc. warnings from dependencies
        moduleLevelDirective: false,
      },
    },
  },
  define: {
    // The Replay worker is served from /assets/ instead (instrument.client.ts)
    __SENTRY_EXCLUDE_REPLAY_WORKER__: true,
  },
  css: { transformer: "lightningcss" },
  optimizeDeps: {
    // sw.ts isn't reachable from the app graph, so its deps would otherwise
    // be discovered lazily, causing an "outdated optimize dep" reload
    include: [
      "dinero.js",
      "localspace",
      "workbox-expiration",
      "workbox-precaching",
      "workbox-routing",
      "workbox-strategies",
      "zod/mini",
    ],
  },
  server:
    trustedHosts.length > 0 ? { host: true, allowedHosts: trustedHosts } : {},
  plugins: [
    devtools({
      consolePiping: { enabled: true },
      enhancedLogs: { enabled: true },
    }),
    jotaiPlugin(),
    trustedTypesPlugin(),
    process.env["ENABLE_BUNDLE_VISUALIZER"] && visualizer({ open: true }),
    tailwindcss(),
    !process.env["VITE_STORYBOOK"] &&
      tanstackStart({
        importProtection: {
          client: {
            // `files` replaces TanStack Start's defaults, so retain the
            // `.server` convention while treating all backend source as server-only.
            files: ["**/*.server.*", "**/packages/backend/src/**"],
            excludeFiles: ["**/node_modules/**"],
          },
        },
      }),
    !process.env["VITE_STORYBOOK"] &&
      mode === "production" && {
        name: "generate-sw-on-build",
        applyToEnvironment: (environment: { name: string }) =>
          environment.name === "client",
        async closeBundle() {
          await generateSw();
        },
      },
    !process.env["VITE_STORYBOOK"] &&
      mode !== "production" && {
        name: "serve-sw-in-dev",
        configureServer(server: ViteDevServer) {
          // Registered as a module SW, so Vite can serve the source directly.
          // Runs before Vite's transform middleware and the SSR handler.
          server.middlewares.use((req, _res, next) => {
            if (req.url === "/sw.js") {
              req.url = "/src/sw.ts";
            }
            next();
          });
        },
      },
    !process.env["VITE_STORYBOOK"] &&
      nitro({
        // The dev server only answers local requests. In compose.dev.yml, those come
        // from the gateway of the container network
        ...(process.env["DEV_TRUSTED_IP"]
          ? {
              devServer: {
                accessControl: {
                  trustedIPs: [process.env["DEV_TRUSTED_IP"]],
                  // trustedIPs only applies to these host names
                  trustedHosts: ["localhost", ...trustedHosts],
                },
              },
            }
          : {}),
        handlers: [
          {
            route: "/**",
            middleware: true,
            handler: "./src/server/body-limit.server.ts",
          },
        ],
        routeRules: {
          // Static files skip the server entry
          "/**": {
            headers: {
              "X-Content-Type-Options": "nosniff",
              "Cross-Origin-Resource-Policy": "same-origin",
            },
          },
          "/sw.js": {
            headers: {
              "Content-Security-Policy": SERVICE_WORKER_CSP,
              "X-Content-Type-Options": "nosniff",
            },
          },
        },
      }),
    react({ compiler: { reportDiagnostics: false } }),
    !process.env["VITE_STORYBOOK"] &&
      process.env["VITE_COVERAGE"] &&
      IstanbulPlugin({
        include: "src/*",
        exclude: ["node_modules", "test/"],
        extension: [".js", ".ts", ".tsx"],
      }),
    process.env["CODECOV_TOKEN"] &&
      codecovVitePlugin({
        enableBundleAnalysis: true,
        bundleName: "frontend",
        uploadToken: process.env["CODECOV_TOKEN"],
        telemetry: false,
      }),
    // Must be last
    process.env["SENTRY_AUTH_TOKEN"] &&
      process.env["SENTRY_ORG"] &&
      process.env["SENTRY_PROJECT"] &&
      process.env["VITE_GIT_COMMIT_SHA"] &&
      sentryTanstackStart({
        authToken: process.env["SENTRY_AUTH_TOKEN"],
        org: process.env["SENTRY_ORG"],
        project: process.env["SENTRY_PROJECT"],
        release: { name: process.env["VITE_GIT_COMMIT_SHA"] },
        reactComponentAnnotation: { enabled: true },
        telemetry: false,
      }),
  ].filter(Boolean),
}));
