// Shared flat config. Every message says HOW to fix, because agents fix from the message text.
// Usage in a repo: `export { default } from "@pungoyal/factory-config/eslint";`
import tseslint from "typescript-eslint";

const fix = (what, how) => `${what}. Fix: ${how}`;

export default tseslint.config(
  { ignores: ["**/dist/**", "**/.next/**", "**/coverage/**", "**/node_modules/**"] },
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true } },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-ignore": true, "ts-nocheck": true, "ts-expect-error": "allow-with-description" }],
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "max-lines": ["error", { max: 400, skipBlankLines: true, skipComments: true }],
      "max-depth": ["error", 3],
      complexity: ["error", 12],
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name=/^(skip|only)$/][callee.object.name=/^(it|test|describe)$/]",
          message: fix("Skipped or focused test", "make the test pass or delete it; never skip"),
        },
        {
          selector: "CallExpression[callee.name='setTimeout'][arguments.length>=2] > Literal",
          message: fix("Magic timeout", "use a named constant from config or an awaitable event"),
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["../../*"], message: fix("Deep relative import", "import from the package's public entry (e.g. @app/core)") },
            { group: ["lodash"], message: fix("lodash import", "use the existing helpers in packages/utils or native APIs") },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.test.ts", "**/*.spec.ts", "tests/**"],
    rules: { "max-lines": "off", "@typescript-eslint/no-non-null-assertion": "off" },
  },
);
