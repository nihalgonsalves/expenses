import { fileURLToPath } from "url";

import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { configDefaults, defineConfig } from "vitest/config";

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  plugins: [
    storybookTest({
      configDir: fileURLToPath(new URL("./.storybook", import.meta.url)),
    }),
  ],
  test: {
    ...(process.env["CI"]
      ? {
          reporters: [
            ...configDefaults.reporters,
            ["html", { singleFile: true, outputDir: "vitest-report" }],
          ],
        }
      : {}),
    coverage: {
      provider: "v8",
    },
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({}),
      instances: [
        {
          browser: "chromium",
        },
      ],
    },
  },
});
