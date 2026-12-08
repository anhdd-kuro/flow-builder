import type { ComponentProps } from 'react';
import ListFieldEditor, { GroupFields as GroupFieldEditor, type ListFieldProps } from './ListFieldEditor';
import PropField from './PropField';

export { emptyNote, type ListFieldChange, type ListLayout } from './ListFieldEditor';

export function GroupFields(props: Omit<ComponentProps<typeof GroupFieldEditor>, 'Field'>) {
  return <GroupFieldEditor {...props} Field={PropField} />;
}

export default function ListField(props: ListFieldProps) {
  return <ListFieldEditor {...props} Field={PropField} />;
}
