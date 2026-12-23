import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // React 19 lint advice: the app loads data in effects on purpose (and sets "today" after mount to avoid a server/browser date mismatch).
  // Kept visible as warnings; rewriting every spot without browser tests would risk breaking working screens.
  { rules: { "react-hooks/set-state-in-effect": "warn", "react-hooks/preserve-manual-memoization": "warn" } },
  // Tests read untyped JSON responses and scripts are plain Node tools: `any` / require() are fine there.
  {
    files: ["tests/**/*.ts", "scripts/**/*.{ts,js}"],
    rules: { "@typescript-eslint/no-explicit-any": "off", "@typescript-eslint/no-require-imports": "off" },
  },
]);

export default eslintConfig;
