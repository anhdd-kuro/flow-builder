import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'oxlint';
import type { UserContentCapOptions } from './vendor/stacki/scripts/eslintPlugin/noFixedUserContentCap.mts';

const root = import.meta.dirname;
const allowlist: unknown = JSON.parse(readFileSync(path.join(root, 'vendor/stacki/test/helpers/userContentCapAllowlist.json'), 'utf8'));

export default defineConfig({
  plugins: ['typescript', 'react'],
  jsPlugins: ['./oxlint-plugin.mts'],
  categories: {
    correctness: 'off',
  },
  ignorePatterns: ['vendor/**', 'test/fixtures/**', '.studio/**', 'dist/**', 'node_modules/**', '**/test-results/**', '**/.wrangler/**'],
  rules: {
    'typescript/ban-ts-comment': 'error',
    'no-array-constructor': 'error',
    'typescript/no-duplicate-enum-values': 'error',
    'typescript/no-empty-object-type': 'error',
    'typescript/no-explicit-any': 'error',
    'typescript/no-extra-non-null-assertion': 'error',
    'typescript/no-misused-new': 'error',
    'typescript/no-namespace': 'error',
    'typescript/no-non-null-asserted-optional-chain': 'error',
    'typescript/no-require-imports': 'error',
    'typescript/no-this-alias': 'error',
    'typescript/no-unnecessary-type-constraint': 'error',
    'typescript/no-unsafe-declaration-merging': 'error',
    'typescript/no-unsafe-function-type': 'error',
    'no-unused-expressions': 'error',
    'no-unused-vars': 'error',
    'typescript/no-wrapper-object-types': 'error',
    'typescript/prefer-as-const': 'error',
    'typescript/prefer-namespace-keyword': 'error',
    'typescript/triple-slash-reference': 'error',
  },
  overrides: [
    {
      files: ['**/*.{ts,tsx,mts,cts}'],
      rules: {
        'no-var': 'error',
        'prefer-const': 'error',
        'prefer-rest-params': 'error',
        'prefer-spread': 'error',
      },
    },
    {
      files: ['**/*.{ts,tsx}'],
      rules: {
        'react/rules-of-hooks': 'error',
        'react/exhaustive-deps': 'error',
        'typescript/no-non-null-assertion': 'error',
        'typescript/consistent-type-imports': 'error',
        'no-unused-vars': [
          'error',
          {
            argsIgnorePattern: '^_',
            varsIgnorePattern: '^_',
          },
        ],
        curly: ['error', 'all'],
        'stacki/no-enum': 'error',
      },
    },
    {
      files: ['src/**/*.{ts,tsx}', 'demo/**/*.{ts,tsx}'],
      rules: {
        'stacki/no-native-select': 'error',
        'stacki/no-native-title': 'error',
      },
    },
    {
      files: ['src/**/*.{ts,tsx}', 'scripts/**/*.ts', 'test/**/*.ts'],
      rules: {
        'typescript/no-unsafe-assignment': 'error',
        'typescript/no-unsafe-argument': 'error',
        'typescript/no-unsafe-member-access': 'error',
        'typescript/no-unsafe-call': 'error',
        'typescript/no-unsafe-return': 'error',
        'typescript/switch-exhaustiveness-check': 'error',
        'typescript/prefer-readonly': 'error',
      },
    },
    {
      files: ['src/features/{bake,cms,componentProperties,components,navigator,pages,preview,project,roles,settings,source,variables}/**/*.{ts,tsx}'],
      rules: {
        'stacki/no-fixed-user-content-cap': ['error', { ...userContentCapOptions(allowlist), project: path.join(root, 'tsconfig.json'), repository: root }],
      },
    },
  ],
});

function userContentCapOptions(input: unknown): Pick<UserContentCapOptions, 'exceptions'> {
  if (typeof input !== 'object' || input === null || !('exceptions' in input) || !Array.isArray(input.exceptions)) {
    throw new Error('userContentCapAllowlist.json: expected { exceptions: [...] }');
  }
  const exceptions = input.exceptions.map((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null || !('kind' in entry) || !('bound' in entry) || !('reason' in entry)) {
      throw new Error('userContentCapAllowlist.json: each exception names a kind, a bound and a reason');
    }
    const { kind, bound, reason } = entry;
    if (kind !== 'outside-world' && kind !== 'pending') {
      throw new Error('userContentCapAllowlist.json: a kind is outside-world or pending');
    }
    const files = 'files' in entry ? entry.files : undefined;
    if (typeof bound !== 'string' || typeof reason !== 'string') {
      throw new Error('userContentCapAllowlist.json: a bound and a reason are text');
    }
    if (files === undefined) {
      return { kind, bound, reason };
    }
    if (!Array.isArray(files) || !files.every((file): file is string => typeof file === 'string')) {
      throw new Error('userContentCapAllowlist.json: files is a list of paths');
    }
    // The file lists repository paths; this config lints from studio/, so Studio's own are read without the prefix.
    const own = files.filter((file) => file.startsWith('studio/')).map((file) => file.slice('studio/'.length));
    return { kind, bound, reason, files: own };
  });
  return { exceptions: exceptions.filter((entry) => !('files' in entry) || entry.files.length > 0) };
}
