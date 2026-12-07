# Adopting StyleX in Flow Builder

Start Phase 4 by verifying **the CSS users actually receive** for one shared primitive. Desktop and Studio can test the official StyleX adapters in their current pipelines. App UI Kit needs its own approach to in-memory extraction and to scoping CSS to the embed host. Keep the UI's existing CSS tokens for the pilot. Move ownership of each semantic token group once computed styles match. The documentation and registry were checked on **2026-12-07**. The standalone fixtures use StyleX and its adapter at **0.19.2** with the unplugin peer at **2.3.11**. [npm runtime](https://registry.npmjs.org/@stylexjs%2fstylex/latest) · [npm adapter](https://registry.npmjs.org/@stylexjs%2funplugin/latest) · [Changelog](https://github.com/meta/stylex/blob/main/CHANGELOG.md)

## Compose styles where the component renders

The compiler analyzes `stylex.create` at build time, emits atomic CSS, and reuses identical rules. Declare styles at module scope using literals and expressions supported by the compiler. Use named exports from `*.stylex.ts` to share theme-dependent values defined with `defineVars` and compile-time values such as breakpoints defined with `defineConsts`. Put conditions such as `:hover`, `:focus-visible`, `@media`, or `@supports` inside the relevant property value and provide an explicit `default`. For measured values, use an arrow function that returns an object literal. The compiler can generate custom properties for values passed at render time. The 0.19.2 compiler fixture also emitted a separate `@property` rule. [Defining styles](https://stylexjs.com/docs/learn/styling-ui/defining-styles/) · [defineConsts](https://stylexjs.com/docs/api/javascript/defineConsts/) · [Compiler options](https://stylexjs.com/docs/api/configuration/babel-plugin/)

`stylex.props(base, variant, state, override)` returns `className` and `style` for React and ignores empty conditional values. Compose in base → variant → state → override order and check the computed styles when shorthand and longhand declarations overlap. Keep `styleResolution` consistent across builds that share the same source. `application-order` is the default. `property-specificity` changes how shorthand and longhand declarations interact. For a component with a style customization API, restrict its prop types with `StyleXStyles<…>` or `StaticStyles<…>`. Use finite unions for choices such as `widthMode`. [Using styles](https://stylexjs.com/docs/learn/styling-ui/using-styles/) · [Variants](https://stylexjs.com/docs/learn/recipes/variants/) · [Static types](https://stylexjs.com/docs/learn/static-types/)

This React example uses `panel` from the theme section. Merging `className` explicitly preserves the caller's CSS hook. When StyleX and existing code both supply inline `style`, merge both on the same DOM element according to which source owns each property. Review JSX spreads placed after `stylex.props` because they can replace the entire `className` or `style` value.

```tsx
import * as stylex from "@stylexjs/stylex";
import { panel } from "./panel.stylex";

const styles = stylex.create({
  base: {
    backgroundColor: panel.surface,
    color: panel.text,
    outlineColor: { default: "transparent", ":focus-visible": panel.focusRing },
    outlineStyle: "solid",
    outlineWidth: 2,
    outlineOffset: 2,
    opacity: { default: 1, ":hover": 0.9 },
  },
  fill: { flexGrow: 1 },
  hug: { flexGrow: 0 },
  pressed: { fontWeight: 650 },
});

type ControlProps = {
  readonly widthMode: "fill" | "hug";
  readonly pressed: boolean;
  readonly disabled: boolean;
  readonly className?: string;
  readonly label: string;
};

export function PanelControl({
  widthMode,
  pressed,
  disabled,
  className,
  label,
}: ControlProps) {
  const styled = stylex.props(
    styles.base,
    styles[widthMode],
    pressed && styles.pressed,
  );
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      className={[className, styled.className].filter(Boolean).join(" ")}
      style={styled.style}
    >
      {label}
    </button>
  );
}
```

Test in a browser when existing CSS and StyleX both set the same property. For normal declarations from the same origin, unlayered CSS takes precedence over layered CSS. `useCSSLayers` controls layer order, `classNamePrefix` controls class names, and `@scope` limits where selectors match. Keep resets, global typography, third-party CSS, and selectors with active consumers. Use `stylex.when.*` where the component controls the DOM marker and the target browsers support the corresponding selector relationship. Use hashed classes and `data-style-src` for diagnostics only because different locations can reuse the same atomic rule. [Unplugin layers](https://stylexjs.com/docs/api/configuration/unplugin/) · [CSS cascade layers](https://www.w3.org/TR/css-cascade-5/#layer-order) · [StyleX when](https://stylexjs.com/docs/api/javascript/when/) · [Debug option](https://stylexjs.com/docs/api/configuration/babel-plugin/#debug)

## Apply themes through the DOM tree

During the pilot, read existing variables such as `var(--space-2)` and `var(--radius-input)` directly. Desktop loads `apps/desktop/src/features/style/tokens.css` through `apps/desktop/src/main.tsx`. Studio loads the vendored copy of that stylesheet through `apps/studio/src/app/main.tsx`. The `.u-surface-*` classes override `--surface-*` according to context, so direct reads preserve the scope of each override. When migrating theme tokens, use flat groups with role-based names such as `surface`, `text`, and `focusRing`. Give each group one owner. `defineVars` creates CSS custom properties and can retain names prefixed with `--` when they are part of an interface shared with another stylesheet. `Theme<typeof panel>` constrains the token group in TypeScript and `stylex.types.*` declares CSS syntax via `@property`. TypeScript checks the API shape. Validate user input at the boundary and test contrast on the rendered UI. [Defining variables](https://stylexjs.com/docs/learn/theming/defining-variables/) · [DefineVars API](https://stylexjs.com/docs/api/javascript/defineVars/) · [Theme type](https://stylexjs.com/docs/api/types/Theme/) · [Types for CSS variables](https://stylexjs.com/docs/api/javascript/types/)

```ts
// panel.stylex.ts
import * as stylex from "@stylexjs/stylex";

const systemDark = "@media (prefers-color-scheme: dark)";

export const panel = stylex.defineVars({
  surface: stylex.types.color({ default: "#ffffff", [systemDark]: "#1c2027" }),
  text: stylex.types.color({ default: "#171a20", [systemDark]: "#f2f4f8" }),
  focusRing: stylex.types.color({
    default: "#234dab",
    [systemDark]: "#a9c2ff",
  }),
});
```

```tsx
// PanelTheme.tsx
import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import type { Theme } from "@stylexjs/stylex";
import { panel } from "./panel.stylex";

const light: Theme<typeof panel> = stylex.createTheme(panel, {
  surface: stylex.types.color("#ffffff"),
  text: stylex.types.color("#171a20"),
  focusRing: stylex.types.color("#234dab"),
});
const dark: Theme<typeof panel> = stylex.createTheme(panel, {
  surface: stylex.types.color("#1c2027"),
  text: stylex.types.color("#f2f4f8"),
  focusRing: stylex.types.color("#a9c2ff"),
});

const schemes = stylex.create({
  auto: { colorScheme: "light dark" },
  light: { colorScheme: "light" },
  dark: { colorScheme: "dark" },
});

const auto: Theme<typeof panel> = stylex.createTheme(panel, {});
const themeByMode = { auto, light, dark };

type PanelThemeProps = {
  readonly mode: keyof typeof themeByMode;
  readonly children: ReactNode;
};

export function PanelTheme({ mode, children }: PanelThemeProps) {
  return (
    <div {...stylex.props(schemes[mode], themeByMode[mode])}>{children}</div>
  );
}
```

In this example, `auto` applies an empty theme to restore media-dependent defaults at that DOM scope, including inside a forced theme. `createTheme` works through CSS inheritance. The 0.19.2 compiler fixture generated both an override class and a defaults class for a partial theme, so omitted tokens receive the group defaults at the new scope. In a Vite 6.4.6 fixture on Chromium 158 emulating a dark system, Auto rendered white text on black and forced Light rendered black text on white. A nested theme that overrode only the text to red received the system default black background. Set every token in a group when nested themes need predictable results. Apply the mode to a common DOM ancestor or reapply the theme at the portal host. The `SegmentedControl` tooltip uses `tooltipHost(anchor)`, so React ancestry and CSS inheritance can follow different nodes. Avoid defining a root-level custom property alias when a descendant overrides the legacy variable and the alias needs to reflect that override. [Creating themes](https://stylexjs.com/docs/learn/theming/creating-themes/) · [Reset Theme](https://stylexjs.com/docs/learn/recipes/reset-themes) · [Light/Dark recipes](https://stylexjs.com/docs/learn/recipes/light-dark-themes/) · [CSS variables](https://www.w3.org/TR/css-variables-1/#defining-variables)

Use `light-dark()` for color tokens with `color-scheme` when the target browsers support it. Studio currently declares `safari16.4`, `firefox121`, and `chrome120` in `apps/studio/scripts/studioClientBuild.ts`. Safari added `light-dark()` in **17.5**, so start with the media condition and forced themes above for the current target. Test on the actual browser targets when using `@property`, CSS scope, or newer CSS features. [WebKit Safari 17.5](https://webkit.org/blog/15383/webkit-features-in-safari-17-5/)

## Verify CSS output for all three build targets

Install `@stylexjs/stylex` wherever the build resolves the source directly and install the compiler in the build environment. Pin the verified versions in the pnpm workspace and the Studio npm release artifact. StyleX 0.19.2 includes `stylex.attrs` for HTML attributes and fixes for dynamic styles, tokens, and CSS layers. Prefer `stylex.props` for React. Use `@stylexjs/unplugin` for new integrations. The older `@stylexjs/esbuild-plugin` package is deprecated. [Unplugin manifest for 0.19.2](https://github.com/meta/stylex/blob/d7e6174c5384c64b87bc5fde1f57eedd7c11c5aa/packages/@stylexjs/unplugin/package.json) · [Changelog](https://github.com/meta/stylex/blob/main/CHANGELOG.md)

| Pipeline | Configuration to try | Repository verification |
| --- | --- | --- |
| Desktop renderer, Vite 6.4.6 | Place `stylex.vite(...)` before the React plugin, set `dev` for the command being run, and use `runtimeInjection: false`. Keep the original CSS entry and verify the `useCSSLayers` policy. | Development HTML includes `/virtual:stylex.css` and the HMR runtime. Editing a shared component updates the app's CSS. Production HTML resolves the correct CSS asset with `base: './'`, the CSP, and the packaged paths. [Vite guide](https://stylexjs.com/docs/learn/installation/vite/) |
| Studio client and demo, esbuild 0.28.2 | Put `stylex.esbuild({ unstable_moduleResolution: { type: 'commonJS' }, treeshakeCompensation: true, … })` in the shared client options. Use `metafile: true` and `write: true`, and keep the CSS entry so esbuild creates `studio.css`. | Check the CSS on disk and the `/studio/studio.css` response. Preserve existing demo plugins. Build the assembled release artifact in a separate Astro project to verify the lockfile and vendor layout. [Esbuild guide](https://stylexjs.com/docs/learn/installation/esbuild/) · [Issue #1938](https://github.com/meta/stylex/issues/1938) |
| App UI Kit, esbuild 0.25.12 | The current pipeline runs two asynchronous builds with `write: false` to collect minified JS and unminified CSS. When a kit primitive uses StyleX, try writing build output to a temporary directory and reading it back, or collect metadata from the build graph with Babel and call `processStylexRules` once. | Check atomic rules in **the stylesheet actually served** and keep identifier generation options consistent for JS and CSS. Verify theme variables in the mount and popup and check that the surrounding host retains its own styles. [Adapter 0.19.2](https://github.com/meta/stylex/blob/d7e6174c5384c64b87bc5fde1f57eedd7c11c5aa/packages/@stylexjs/unplugin/src/esbuild.js) · [processStylexRules](https://stylexjs.com/docs/api/configuration/babel-plugin/#processstylexrules) |

**Standalone fixture results.** The HTML imports `src/main.ts`, which imports the CSS entry and `tokens.stylex.ts` and calls `stylex.create` with a token that defaults to `rebeccapurple` and a hover state. The Vite 6.4.6 production build emitted the token reference, the token declaration, and the hover rule. The Vite development HTML received the CSS link and runtime script, and the virtual stylesheet returned **HTTP 200** with both the rule and the token declaration. HMR was disabled for the endpoint check, and the fixture ran without the React plugin. With esbuild 0.28.2 writing to disk and the working directory matching `absWorkingDir`, the default build emitted a token reference and omitted its declaration. Setting `treeshakeCompensation: true` emitted both. In the same 0.28.2 fixture with compensation enabled, running the script from the configured `absWorkingDir` produced 278 bytes of CSS. Running it from `/tmp` with the same `absWorkingDir` produced 58 bytes containing only the CSS entry. Both builds reported success. With the same compensation setting, esbuild 0.25.12 returned only the entry CSS in memory when `write: false`. Setting `write: true` emitted both the rule and the token declaration. [Treeshake compensation](https://stylexjs.com/docs/api/configuration/babel-plugin/#treeshakecompensation) · [Issue #1938](https://github.com/meta/stylex/issues/1938)

The 0.19.2 esbuild adapter prefers CSS files named `index.css` or `style.css` and falls back to the first CSS file. The adapter appends CSS after the build, resolves paths from the metafile relative to `process.cwd()`, and ignores I/O errors in that hook. Check the actual working directory and the CSS asset the HTML loads, even when the build succeeds. The Vite adapter accepts `cssInjectionTarget`. The esbuild adapter in this version selects the file itself. Check cache behavior after a StyleX-only change because appending CSS after hashing can affect configurations with hashed filenames. [Adapter source for 0.19.2](https://github.com/meta/stylex/blob/d7e6174c5384c64b87bc5fde1f57eedd7c11c5aa/packages/@stylexjs/unplugin/src/esbuild.js) · [Issue #1939](https://github.com/meta/stylex/issues/1939)

Studio copies shared primitives to its vendor directory using `apps/studio/scripts/shared-source.json` and assembles the imports. When adding a token module, preserve its relative path in the workspace and vendor layouts. Add it to the inventory if Studio uses it. Verify StyleX resolution before using cross-package aliases. Issue #1940 reproduces a problem with the `#/*` alias, so test Studio's namespace separately. The App UI Kit entry uses `SegmentedTabs` and the kit primitives. `SegmentedControl` is the Desktop and Studio pilot. Both share indicator logic. Consult `apps/desktop/src/features/apps/uiKit/kitElements.tsx`, `apps/desktop/scripts/build/appUiKitSource.mts`, and `apps/desktop/test/renderer/ui/segmentedControlPackage.test.js` when changing the build. The existing test uses synchronous esbuild. The adapter plugin requires an asynchronous build or extraction that runs separately from the synchronous build. [Theme resolution](https://stylexjs.com/docs/api/configuration/babel-plugin/#unstable_moduleresolution) · [Issue #1940](https://github.com/meta/stylex/issues/1940) · [esbuild sync API](https://esbuild.github.io/api/#sync-api)

**CSS scope fixture results.** The Chromium 158 fixture assigned the same atomic class inside and outside `.stacki-ui`. With CSS defaults on `:root` wrapped in `@scope (.stacki-ui)`, both spans stayed green. Moving the token default to `:scope` inside that scope turned the kit span purple and left the outside span green. Put the defaults on the kit host or use a suitable legacy token. The fixture used the generated variable name to demonstrate selector behavior. In production, resolve that name from the pipeline or use a declared interface. When the compiler emits `@layer` or `@property`, check the cascade and property registration independently because class prefixes and selector scope serve different purposes. Safari supports `@scope` from **17.4**, and Firefox enables it by default from **146**. Use these versions when checking actual embed hosts. Studio client browser targets are separate. [CSS Scope](https://drafts.csswg.org/css-cascade-6/#scope-atrule) · [WebKit Safari 17.4](https://webkit.org/blog/15063/webkit-features-in-safari-17-4/) · [Firefox 146](https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/146#css)

## Production experience informs test coverage

**Linear** prepared tokens and primitives, kept existing CSS during a staged rollout, used codemods with regression tests, and checked hover, theme branches, and layout on the rendered UI. The team kept CSS Modules where it used global selectors or DOM from external libraries. A Linear engineer described automating changes with codemods and agents, then having people review difficult hover states. Linear's CPU measurements reflect its application and its previous styled-components setup. Establish Flow Builder's own baseline for CSS and JS downloads, startup, and interactions. [Linear engineering](https://linear.app/now/styling-linear-for-the-future-stylex) · [Kenneth Skovhus on X](https://x.com/kenneth_skovhus/status/2069420789166727327) · [Linear on X](https://x.com/linear/status/2092965309992861994)

**Polar** tested Orbit with semantic tokens, primitives such as Box and Text with union-typed props, and lint rules that block some choices outside the design system. The team rolled it out alongside Tailwind and used `light-dark()` for colors. The trial is still adding tokens. For Flow Builder, constrain token choices at the component API and preserve HTML semantics. StyleX types can still accept valid CSS values outside the app's token set. [Polar Orbit](https://polar.sh/blog/orbit-llm-safe-design-system) · [Emil Widlund on X](https://x.com/emilwidlund/status/2066804861325217948)

**Meta's Astryx** tests examples installed outside the monorepo from packed packages. Workspace symlinks, hoisting, and Vite prebundling can hide packaging failures. Apply the same check to standalone Studio. Install the release artifact, then assert default tokens, theme overrides, and CSS layers in a browser. [Astryx testing wiki](https://github.com/meta/astryx/wiki/Testing-Example-Apps)

**Community discussions** document editor organization and historical integration issues. Zaydek shared how to fold style code in the editor on X. A maintainer confirmed that the two declaration layouts discussed emit the same CSS. Reddit comments from 2023 to 2025 describe difficulties with SWC and a Next.js project that combined StyleX with Tailwind for Lexical. Those setups are self-reported and version-specific. Choose each bundler adapter from the current documentation. The X posts were verified through public embeds when the web reader could not open individual post pages. [Zaydek on X](https://x.com/username_ZAYDEK/status/1798661847719280724) · [StyleX Discussion #599](https://github.com/meta/stylex/discussions/599) · [Reddit discussion on SWC](https://www.reddit.com/r/reactjs/comments/18irg9e/comment/kwzkj14/) · [Reddit discussion on Next.js and Lexical](https://www.reddit.com/r/reactjs/comments/1hsxiv0/comment/m590aig/) · [Installation](https://stylexjs.com/docs/learn/installation/)

## Validate pilot behavior and release artifacts

Record a baseline for `packages/ui/src/SegmentedControl.tsx` and its current CSS using `docs/flow-builder-migration-plan.md`. Review callers in Props, Component Canvas, and tests before editing class hooks. Migrate a small group of rules and retain `u-segmented-*`, inline styles based on indicator measurements, and the tooltip portal. Check default, selected, disabled, hover, keyboard focus, fill and hug modes, responsive behavior, reduced motion, RTL, and theme inside a dialog. Include an actual override from neighboring feature CSS. A CSS file's presence verifies only the loading path. Assert the computed style on the same DOM node to verify the cascade.

Start Desktop cold, edit a single value to exercise HMR, and inspect the packaged HTML and CSS. Run Studio in the browser, run the demo, and install the standalone artifact outside the workspace using its npm lockfile. For App UI Kit, check a real control and its popup in a host with its own CSS. Include an element outside the scope with the same generated class. Check renderer tests that compile the component directly and verify React identity in the dependency graph. The upstream issues on lazy module CSS and cache hashing suggest two targeted tests for the pinned bundler and version. [Vite lazy CSS #1919](https://github.com/meta/stylex/issues/1919) · [Vite CSS hash #1889](https://github.com/meta/stylex/issues/1889)

**Verification status.** The fixtures checked compiler output, the Vite development HTTP endpoint, the 0.19.2 esbuild adapter, and computed color in a small scoped region on Chromium. The React example above passed strict TypeScript and built with Vite. On Chromium with the system set to Dark, Light, Dark, and Auto nested inside Light produced the expected colors. The pilot still needs to verify actual HMR, production Flow Builder builds, the Studio demo, the release artifact, Windows development, Safari and Firefox, and bundle size or performance comparisons.

See the source notes for [API and themes](source-notes/stylex-api.md), [build pipelines](source-notes/build-targets.md), and [community research](source-notes/community.md).