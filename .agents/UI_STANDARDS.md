# UI standards

These conventions cover Desktop, Studio and the Studio demo. Desktop UI and test paths are relative to `apps/desktop/`. See [UI conventions](../docs/ui-conventions.md) for product patterns.

## Code display

Anywhere the UI shows code, it is syntax highlighted: read-only through `CodeBlock` or
`CodeInline` (`src/ui/CodeBlock.tsx`), editable through a CodeMirror editor. Shell commands
are code; logs and a name in a sentence are not.

## Dropdowns

A choice from a list is always the custom dropdown, `Dropdown` (`src/ui/Dropdown.tsx`),
never a native `<select>`, in Desktop, Studio and the demo alike. Why: a native select draws
the operating system's menu, which cannot be styled or themed, so it looks and behaves unlike
every other menu; one component keeps the look, the keyboard and the check at the end of the
row the same everywhere. `stacki/no-native-select` rejects `<select>` and `createElement('select')`.

## Tooltips

Hover text is always the app's own tip: put `data-tooltip="…"` on the element (drawn by
`GlobalTooltip`, `src/ui/GlobalTooltip.tsx`), never `title`, in Desktop, Studio and the demo alike;
an icon-only control also keeps an `aria-label`. Why: the browser's tooltip is drawn by the operating
system, cannot be styled or themed, waits its own long delay and covers the app's own tips.
`stacki/no-native-title` and `test/renderer/ui/nativeTitleCollision.test.ts` reject a `title`
(an iframe's `title`, its accessible name, is the one exception).

## Scroll containers

Every element with `overflow` `auto`, `scroll` or `overlay` declares `scrollbar-gutter: stable`
in the same rule (`scrollbarGutter: 'stable'` in a style object). Never as a universal `*` rule:
it also narrows `overflow: hidden` boxes. Exceptions go in `test/helpers/scrollGutterAllowlist.json`
with a reason ([scroll-gutter conventions](../docs/scroll-gutter.md)). Why: content jumping sideways when a scrollbar enters or
leaves reads as a bug; one declared rule per container keeps the layout stable everywhere.
`test/renderer/ui/scrollGutter.test.ts` rejects a scroll container without it.
