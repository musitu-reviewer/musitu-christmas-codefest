// Lints the JavaScript (build, tests). TypeScript is checked by tsc in strict mode.
export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-unused-vars': 'error', 'no-unreachable': 'error', 'no-dupe-keys': 'error',
      'no-constant-condition': 'error', eqeqeq: 'error', 'no-eval': 'error', 'no-implied-eval': 'error',
    },
  },
];
