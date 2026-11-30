// =====================================================
// ESLint flat config (v5.48.0, cierre del plan — tarea 1 de la Fase 1)
// =====================================================
// El plan pedía «vitest y eslint obligatorios antes del bump». La puerta
// de vitest existía desde v5.46, pero eslint 9 no podía correr: faltaba
// esta configuración flat (el formato nuevo de ESLint 9). Reglas de
// ERROres: solo las que cazan roturas reales (variable indefinida, claves
// duplicadas, código inalcanzable) — nada de estilo, para que la puerta
// no moleste en un cambio urgente (mitigación del riesgo 1 del plan).
// El resto de hallazgos van como avisos.
import globals from "globals";

export default [
  {
    ignores: [
      "node_modules/**",
      "coverage/**",
      "backups/**",
      "dist/**",
      "**/*.min.js", // vendor: supabase-js.min.js, zxing.min.js
    ],
  },
  {
    files: ["js/**/*.js", "sw.js", "tests/**/*.js", "scripts/**/*.mjs", "eslint.config.js"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: { ...globals.browser, ...globals.node, ...globals.serviceworker },
    },
    rules: {
      // Errores: roturas reales que la suite puede no ver
      "no-undef": "error",
      "no-dupe-keys": "error",
      "no-dupe-args": "error",
      "no-redeclare": "error",
      "no-unreachable": "error",
      "no-constant-condition": ["error", { checkLoops: "allExceptWhileTrue" }],
      "no-fallthrough": "error",
      // Avisos: higiene, no bloquean
      "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }],
      "no-empty": "warn",
      "no-eval": "warn",
      eqeqeq: ["warn", "smart"],
    },
  },
];
