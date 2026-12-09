// Use ESLint's selector visitor for the printer and determinism boundaries until Oxlint ships it natively.
import { builtinRules } from 'eslint/use-at-your-own-risk';
import stacki from './index.mts';

export default {
  ...stacki,
  rules: { ...stacki.rules, 'restricted-syntax': builtinRules.get('no-restricted-syntax') },
};
