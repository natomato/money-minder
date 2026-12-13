import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import importPlugin from "eslint-plugin-import";
import jest from "eslint-plugin-jest";
import jestDom from "eslint-plugin-jest-dom";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import testingLibrary from "eslint-plugin-testing-library";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // Global ignores
  {
    ignores: [
      "node_modules",
      "build",
      ".react-router",
      "playwright-report",
      "test-results",
      "coverage",
      "dev_notes.md",
    ],
  },

  // Base
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },

  // React
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    extends: [
      react.configs.flat.recommended,
      react.configs.flat["jsx-runtime"],
      reactHooks.configs.flat["recommended-latest"],
      jsxA11y.flatConfigs.recommended,
    ],
    settings: {
      react: {
        version: "detect",
      },
      formComponents: ["Form"],
      linkComponents: [
        { name: "Link", linkAttribute: "to" },
        { name: "NavLink", linkAttribute: "to" },
      ],
    },
    rules: {
      "react/jsx-no-leaked-render": ["warn", { validStrategies: ["ternary"] }],
      // Label text for start/stop selectors is nested at depth 3 (label > div > span)
      "jsx-a11y/label-has-associated-control": ["error", { depth: 3 }],
    },
  },

  // Domain language (GLOSSARY.md): keep the retired vocabulary out of the code.
  // ErrorBoundary is React Router's export name, not the old Stream boundary.
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            ":matches(Identifier, JSXIdentifier)[name=/duration|(?<!error)boundary|savings/i]",
          message:
            "Use the GLOSSARY.md terms: Length (not Duration), Anchor (not boundary), Balance or Starting Balance (not savings).",
        },
      ],
    },
  },

  // Typescript
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      importPlugin.flatConfigs.recommended,
      importPlugin.flatConfigs.typescript,
    ],
    settings: {
      "import/internal-regex": "^~/",
      "import/resolver": {
        node: {
          extensions: [".ts", ".tsx"],
        },
        typescript: {
          alwaysTryTypes: true,
        },
      },
    },
    rules: {
      "import/order": [
        "error",
        {
          alphabetize: { caseInsensitive: true, order: "asc" },
          groups: ["builtin", "external", "internal", "parent", "sibling"],
          "newlines-between": "always",
        },
      ],
    },
  },

  // Jest/Vitest
  {
    files: ["**/*.test.{js,jsx,ts,tsx}"],
    extends: [
      jest.configs["flat/recommended"],
      jestDom.configs["flat/recommended"],
      testingLibrary.configs["flat/react"],
    ],
    languageOptions: {
      globals: {
        ...globals.jest,
      },
    },
    settings: {
      jest: {
        // we're using vitest which has a very similar API to jest
        // (so the linting plugins work nicely), but it means we have to
        // explicitly set the jest version.
        version: 28,
      },
    },
  },

  // Turn off stylistic rules that conflict with Prettier (keep last)
  prettier,
);
