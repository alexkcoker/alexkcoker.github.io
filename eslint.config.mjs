/**
 * ESLint flat config. `next lint` was removed in Next.js 16, so linting runs
 * through the ESLint CLI directly (`npm run lint`), using Next's shared config.
 */
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: ['.next/**', 'out/**', 'node_modules/**', 'next-env.d.ts'],
  },
];

export default config;
