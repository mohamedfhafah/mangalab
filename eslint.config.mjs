import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import unusedImports from "eslint-plugin-unused-imports";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    ".npm/**",
  ]),
  {
    plugins: {
      "unused-imports": unusedImports,
    },
    rules: {
      // Disable the base rule as it can report incorrect errors
      "@typescript-eslint/no-unused-vars": "off",
      // Use unused-imports plugin for auto-fixing
      "unused-imports/no-unused-imports": "error",
      "unused-imports/no-unused-vars": [
        "warn",
        { vars: "all", varsIgnorePattern: "^_", args: "after-used", argsIgnorePattern: "^_" }
      ],
      // Disable cosmetic rules that don't affect functionality
      "react/no-unescaped-entities": "off", // Apostrophes in UI text are fine
      "@next/next/no-img-element": "off", // Using <img> for dynamic/blob URLs is intentional
    },
  },
  {
    files: ["**/*.cjs", "**/list-models.js"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
]);

export default eslintConfig;
