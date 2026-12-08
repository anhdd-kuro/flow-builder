import { ResetLabel } from '../../ui/ResetLabel';

export function FolderTitle(props: { readonly label: string; readonly customized: boolean; readonly busy: boolean; readonly onReset: () => void }) {
  return (
    <span className="app-folder-title">
      <ResetLabel
        label={props.label}
        active={props.customized}
        onReset={() => {
          // A reset during a save would overwrite it from a stale base.
          if (!props.busy) {
            props.onReset();
          }
        }}
      />
    </span>
  );
}
