import { noEnum } from './vendor/stacki/scripts/eslintPlugin/noEnum.mts';
import { noFixedUserContentCap } from './vendor/stacki/scripts/eslintPlugin/noFixedUserContentCap.mts';
import { noNativeSelect } from './vendor/stacki/scripts/eslintPlugin/noNativeSelect.mts';
import { noNativeTitle } from './vendor/stacki/scripts/eslintPlugin/noNativeTitle.mts';

export default {
  meta: { name: 'stacki' },
  rules: {
    'no-native-select': noNativeSelect,
    'no-native-title': noNativeTitle,
    'no-enum': noEnum,
    'no-fixed-user-content-cap': noFixedUserContentCap,
  },
};
