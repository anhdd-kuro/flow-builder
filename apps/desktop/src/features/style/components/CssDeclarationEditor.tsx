import { useCodeChips } from '../codeChips/CodeChips';
import { CodeEditor, type CodeEditorProps } from './CssCodeEditor';

export function CssDeclarationEditor(props: Omit<CodeEditorProps, 'variables' | 'decoration'>) {
  // The base editor offers typed variables. Chips provide only the declaration popovers.
  const chips = useCodeChips('stylesheet', { typing: 'elsewhere' });
  return <CodeEditor {...props} variables={{ kind: 'declarations' }} decoration={chips} />;
}
