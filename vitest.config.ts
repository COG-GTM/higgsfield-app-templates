import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: [
      {
        find: /^@\//,
        replacement: fileURLToPath(new URL("./", import.meta.url)),
      },
    ],
  },
  test: {
    include: ["tests/**/*.test.{mjs,ts,tsx}"],
    environment: "node",
    setupFiles: ["tests/setup.ts"],
    coverage: {
      provider: "v8",
      reportOnFailure: true,
      reporter: ["text", "text-summary", "json-summary", "lcov"],
      include: [
        "app/**/*.{ts,tsx}",
        "components/**/*.{ts,tsx}",
        "generation/**/*.{ts,tsx}",
        "layouts/**/*.{ts,tsx}",
        "lib/**/*.{ts,tsx}",
        "proxy.ts",
        "next.config.ts",
        "scripts/**/*.mjs",
      ],
      exclude: ["**/*.d.ts"],
    },
  },
})
