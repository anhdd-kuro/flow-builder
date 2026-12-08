import type { AuditFinding } from '../../../shared/page/auditFindings';
import { ElementComponentIcon, FileIcon, PagePanelIcon } from '../../ui/Icons';

export function FileKindIcon(props: { readonly file: string; readonly kind: AuditFinding['fileKind'] | undefined }) {
  const icon =
    props.kind === 'page' || props.file.startsWith('src/pages/') ? (
      <PagePanelIcon size={14} />
    ) : props.file.endsWith('.astro') ? (
      <ElementComponentIcon size={14} />
    ) : (
      <FileIcon size={14} />
    );
  return <span className="audits-occurrence-icon">{icon}</span>;
}
