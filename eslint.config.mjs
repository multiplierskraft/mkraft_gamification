import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The Grove and the Summit Window came across from the Vite app as is. Their three.js code
  // mutates refs and scene objects during render frames (normal for @react-three/fiber), which
  // the React Compiler rules flag. Warn rather than fail until each file is refactored.
  {
    files: ["components/mycelia/**", "components/summit/**"],
    rules: {
      "react-hooks/immutability": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/static-components": "warn",
      "react/no-unescaped-entities": "off",
    },
  },
  // engine/ holds the game rules shared by the browser and the server: keep it pure.
  {
    files: ["engine/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["react", "react-*", "react/*", "three", "three/*", "@react-three/*", "next", "next/*"],
              message: "engine/ must stay free of React, three.js and Next.js so the server can run it.",
            },
            {
              group: ["@/components/*", "@/app/*", "@/server/*"],
              message: "engine/ must not depend on the app, the UI or the server.",
            },
          ],
        },
      ],
      "no-restricted-globals": ["error", "window", "document", "localStorage", "sessionStorage"],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
