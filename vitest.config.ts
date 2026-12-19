import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["packages/*/vitest.config.ts"],
    ...(process.env.CI
      ? {
          reporters: [
            ...configDefaults.reporters,
            ["junit", { outputFile: "junit.xml" }],
            ["html", { singleFile: true, outputDir: "vitest-report" }],
          ],
        }
      : {}),
  },
});
