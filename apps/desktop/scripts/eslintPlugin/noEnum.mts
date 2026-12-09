import type { TSESLint } from '@typescript-eslint/utils';

// Non-negotiable 3: string-literal unions and `as const` arrays, never `enum`.
export const noEnum: TSESLint.RuleModule<'enum', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'No enums (AGENTS.md non-negotiable 3).' },
    messages: {
      enum: 'Use a string-literal union with an `as const` array instead of `enum` (AGENTS.md §1).',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    return {
      TSEnumDeclaration: (node) => context.report({ node, messageId: 'enum' }),
    };
  },
};
