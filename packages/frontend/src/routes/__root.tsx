import type { QueryClient } from "@tanstack/react-query";
import {
  ClientOnly,
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  ScriptOnce,
} from "@tanstack/react-router";
import { MotionConfig } from "motion/react";
import { useEffect } from "react";
import installTrustedTypes from "virtual:install-trusted-types";

import {
  THEME_DEFAULT,
  ZTheme,
} from "@nihalgonsalves/expenses-shared/types/theme";

import { PWAInstall } from "#/components/pwa-install";

import { appConfigQueryOptions } from "../api/config.functions";
import { transactionDraftQueries } from "../api/transaction-draft.functions";
import { useOffLineToaster } from "../api/use-off-line-toaster";
import { usePrefetchQueries } from "../api/use-prefetch-queries";
import { userApi } from "../api/user.functions";
import { Devtools } from "../components/devtools";
import { TooltipRoot } from "../components/tooltip-root";
import { Toaster } from "../components/ui/toaster";
import { config } from "../config";
import mainCss from "../main.css?url";
import { useSwUpdateCheck } from "../register-sw";
import {
  getThemeModeAttribute,
  getThemePreference,
  useThemeSync,
} from "../state/theme";

const GlobalHookContainer = () => {
  useSwUpdateCheck();
  useOffLineToaster();
  usePrefetchQueries();
  useThemeSync();

  useEffect(() => {
    document.body.dataset["hydrated"] = "true";
  }, []);

  return null;
};

export type RouterContext = {
  queryClient: QueryClient;
};

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context: { queryClient } }) => {
    const user = queryClient.query(userApi.me.queryOptions()).catch(() => null);

    const configResult = queryClient
      .query(appConfigQueryOptions())
      .catch(() => null);

    const resolvedUser = await user;

    if (resolvedUser) {
      // The sidebar reads drafts (useHasTransactionDrafts)
      await queryClient
        .query({
          ...transactionDraftQueries.drafts.queryOptions(),
          staleTime: "static",
        })
        .catch(() => null);
    }

    return {
      user: resolvedUser,
      config: await configResult,
      themePreference: await getThemePreference(),
    };
  },
  head: ({ match }) => ({
    title: "Expenses",
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content:
          "width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no,viewport-fit=cover",
      },
      {
        name: "color-scheme",
        content:
          getThemeModeAttribute(match.context.themePreference) ?? "light dark",
      },
      { name: "theme-color", content: "hsl(201, 100%, 46%)" },
    ],
    links: [
      {
        rel: "manifest",
        href: "/manifest.webmanifest",
        crossOrigin: "use-credentials",
      },
      { rel: "stylesheet", href: mainCss },
      { rel: "icon", href: "/assets/icon-monochrome.svg", sizes: "any" },
    ],
  }),
  component: () => (
    <>
      <GlobalHookContainer />
      <MotionConfig reducedMotion="user">
        <Outlet />
      </MotionConfig>
      <TooltipRoot />
      <Toaster />
      <ConditionalPWAInstall />
      {import.meta.env.DEV && !config.VITE_INTEGRATION_TEST ? (
        <ClientOnly>
          <Devtools />
        </ClientOnly>
      ) : null}
    </>
  ),
  shellComponent: RootDocument,
});

const ConditionalPWAInstall = () => {
  const { user } = Route.useRouteContext();

  if (!user) return null;

  return (
    <ClientOnly>
      <PWAInstall />
    </ClientOnly>
  );
};

function RootDocument({ children }: { children: React.ReactNode }) {
  const { user, themePreference } = Route.useRouteContext();
  const parsedTheme = ZTheme.catch(THEME_DEFAULT).parse(user?.theme);

  return (
    <html
      lang="en"
      data-theme={parsedTheme}
      data-mode={getThemeModeAttribute(themePreference)}
    >
      <head>
        {/* First: inline scripts run before the (async) module entry, so the
            Trusted Types default policy exists before any app code runs */}
        <ScriptOnce>{installTrustedTypes}</ScriptOnce>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
