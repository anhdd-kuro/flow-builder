# StyleX compilation, theming, and CSS coexistence

StyleX documentation, the upstream changelog, and the package registry were checked on 2026-12-07. `npm view` returned `0.19.2` for both the runtime and the Babel compiler. The compiler fixture used those packages in a temporary directory. [Runtime on npm](https://www.npmjs.com/package/@stylexjs/stylex) · [Upstream changelog](https://github.com/meta/stylex/blob/main/CHANGELOG.md)

## Compiler inputs and style composition

### Takeaway

Declare static styles next to the component that uses them. Select variants from a finite set such as `fill` and `hug`. Use dynamic styles for values determined by measurement or interaction.

### Cited Findings

- The compiler turns `stylex.create` declarations into atomic CSS. Components can share a single rule for the same declaration. `stylex.props(...)` returns `className` and `style` for React. `stylex.attrs(...)` returns `class` and a `style` string for consumers that use HTML attributes. The compiler can resolve composition from static arguments. Enable the compiler and verify that production loads the emitted CSS. [Introduction to StyleX](https://stylexjs.com/docs/learn/) · [props API](https://stylexjs.com/docs/api/javascript/props/) · [attrs API](https://stylexjs.com/docs/api/javascript/attrs/)
- Values in `create` must be statically analyzable at build time. Use literals, objects, simple expressions supported by the compiler, or the compiler APIs. Avoid object spreads, custom helper functions, and arbitrary imported values. Share values through `defineVars` or `defineConsts` in a `.stylex.ts` module. `defineConsts` emits the literal in the build output and suits breakpoints, easing, and static values that stay the same across themes. The documentation records `enableMediaQueryOrder` as unsupported for `defineConsts`. [Defining styles](https://stylexjs.com/docs/learn/styling-ui/defining-styles/) · [defineConsts API](https://stylexjs.com/docs/api/javascript/defineConsts/)
- For measured values, use a dynamic arrow function that accepts simple identifier parameters and returns an object literal directly. The compiler emits a static rule that uses a CSS custom property and assigns its value at render time. The 0.19.2 fixture emitted `@property` with `inherits: false` for the `transform` variable. The runtime included the variable in the `style` string returned by `attrs`. [Dynamic styles](https://stylexjs.com/docs/learn/styling-ui/defining-styles/#dynamic-styles) · [Maintainer discussion](https://github.com/meta/stylex/discussions/849)
- `props(base, variant, state, override)` accepts arrays and conditional expressions, including `null`, `undefined`, and `false`. The default `application-order` gives precedence to styles applied later. `property-specificity` gives longhands precedence over shorthands according to its own rules. Set the same `styleResolution` in every build and lint configuration that uses the shared source. Check composition where shorthands, longhands, or states affect the same property. [Using styles](https://stylexjs.com/docs/learn/styling-ui/using-styles/) · [Babel plugin configuration](https://stylexjs.com/docs/api/configuration/babel-plugin/)
- Put pseudo-classes inside the property value and pseudo-elements at the style namespace level as keys. Conditional values use `default` and can nest conditions. The 0.19.2 fixture emitted CSS for `:hover`, `@media` from `defineConsts`, `@container`, and `@supports`. `stylex.when` supports relationships with DOM markers, including ancestors, siblings, and descendants. `siblingAfter`, `anySibling`, and `descendant` use `:has()`. [Pseudo selectors and conditions](https://stylexjs.com/docs/learn/styling-ui/defining-styles/) · [when API](https://stylexjs.com/docs/api/javascript/when/)
- The changelog records the return of `attrs` in 0.18.2, the addition of `@stylexjs/atoms` in 0.19.0, the removal of `enableDebugClassNames` in 0.19.1, and fixes for `attrs`, dynamic styles, `defineConsts`, and CSS layers in 0.19.2. Upstream marks `stylex.env` and the nested token and theme APIs as experimental. [Upstream changelog](https://github.com/meta/stylex/blob/main/CHANGELOG.md) · [env API](https://stylexjs.com/docs/api/javascript/env)

### Inferences

- Use `stylex.props` explicitly in the pilot so the composition point is visible and reliance on `sxPropName` is limited. Preserve class selectors required by existing contracts. Merge caller classes, measured inline `style`, and StyleX props explicitly on the same DOM element to prevent later spreads from overwriting earlier props.
- Use `StyleXStyles<{ ... }>` for primitives that deliberately let callers override specific properties. Use `StaticStyles<{ ... }>` for APIs that accept static styles only. Prefer domain props such as `widthMode` and `disabled` for components with fixed layout behavior.
- Treat `data-style-src` as a debugging clue. Atomic rules can be shared across namespaces, and a component can have several DOM instances. Phase 5 needs separate identification of the instance and call site before writing changes back to source. [Debug option](https://stylexjs.com/docs/api/configuration/babel-plugin/#debug) · [Phase 5 plan](../../../../../docs/flow-builder-migration-plan.md)

### Gaps

- The Babel fixture checked emitted CSS and JavaScript. Separate fixtures should verify overlapping media condition order, dynamic runtime behavior in SSR, and delivery of the emitted CSS for each bundler.

## Theme selection and scope

### Takeaway

The pilot can read `var(--…)` values already supplied by the app. When moving token ownership to StyleX, export flat groups of semantic tokens from `*.stylex.ts`. Apply each theme mode at a DOM root shared with the relevant portal host.

### Cited Findings

- `defineVars` creates CSS custom properties with hashed names by default. Keys that start with `--` preserve their names for use by external CSS, such as established token contracts. The API requires named exports from `.stylex.js` or `.stylex.ts`. The Babel docs configure `unstable_moduleResolution` with `type: 'commonJS'` for ESM and use an absolute `rootDir` as a fallback. The theming API is stable. Resolution option names and shapes may change. `treeshakeCompensation` inserts a side-effect import when a bundler tree-shakes a variable module after transformation. [defineVars API](https://stylexjs.com/docs/api/javascript/defineVars/) · [Module resolution configuration](https://stylexjs.com/docs/api/configuration/babel-plugin/#unstable_moduleresolution) · [Treeshake compensation](https://stylexjs.com/docs/api/configuration/babel-plugin/#treeshakecompensation)
- `createTheme(vars, overrides)` applies to a DOM element and its descendants through CSS variable inheritance. When several themes for the same variable group apply to an element, the last one wins. Omitted variables revert to their `defineVars` defaults, including when an ancestor overrides them. The 0.19.2 fixture confirmed that the compiler emits both the override class and the group defaults class. [Creating themes](https://stylexjs.com/docs/learn/theming/creating-themes/) · [createTheme API](https://stylexjs.com/docs/api/javascript/createTheme/)
- Light, Dark, and Auto can be implemented as explicit modes. Auto uses conditional tokens with `@media (prefers-color-scheme: dark)`. For color values on supported browsers, the upstream recipe uses `light-dark(lightColor, darkColor)` and sets `color-scheme` per mode. Use conditions or explicit themes for changes to values such as shadows, opacity, or assets. [Light and Dark Themes](https://stylexjs.com/docs/learn/recipes/light-dark-themes/)
- `Theme<typeof vars>` constrains a theme to its variable group. `stylex.types.*` declares CSS syntax for values such as colors and lengths through `@property`. `StyleXStyles` and `StaticStyles` describe TypeScript props. The docs identify structural typing edge cases that can admit extra properties. These types support compilation and editor tooling. User-supplied values from the editor still pass through the boundary parser. [Theme type](https://stylexjs.com/docs/api/types/Theme/) · [CSS variable types](https://stylexjs.com/docs/api/javascript/types/) · [Static types](https://stylexjs.com/docs/learn/static-types/)

### Inferences

- Prioritize semantic token groups that have callers, such as surface, text, border, spacing, and motion. Use an internal palette where it helps reuse colors. Give each variable one owner. Avoid generating a variable group per component for single-instance overrides. A maintainer notes that more inherited variables incur costs and can reduce deduplication. [StyleX discussion #849](https://github.com/meta/stylex/discussions/849)
- Avoid self-references such as `theme.surface = tokens.surface` when overriding the same token. A fixture with another token of the same shape emitted `--hashed:var(--hashed)`. An alias declared at `:root` can resolve its reference to a legacy variable at `:root` before descendants inherit it. Read the legacy variable directly if descendants can override it locally. [CSS Variables Level 1](https://www.w3.org/TR/css-variables-1/#defining-variables)
- When changing a panel theme, test its rendered tooltips, popovers, and dialogs. `SegmentedControl` renders its tooltip through a portal selected by `tooltipHost(anchor)`. A theme on the React wrapper may sit outside the tooltip's CSS inheritance path. Apply the mode to a shared DOM ancestor, or apply it again at the portal host when the scope needs to stay local. [SegmentedControl](../../../../../packages/ui/src/SegmentedControl.tsx) · [Creating themes](https://stylexjs.com/docs/learn/theming/creating-themes/)

### Gaps

- Support for `light-dark()` and `:has()` across the Studio browser matrix and shipped Electron version remained unverified in this research pass. App performance and portal theme behavior also remained unmeasured.

## Using existing CSS alongside StyleX

### Takeaway

Keep the CSS entry for resets, global rules, and existing tokens. Migrate atomic styles one primitive at a time and verify computed styles from the loaded stylesheet on all three build targets.

### Cited Findings

- The unplugin consumes compiler metadata and appends CSS to an asset or emits `stylex.css`. The official Vite setup retains a shared CSS entry that can hold resets and global styles. Development HMR and production extraction have separate loading paths. `dev` or `runtimeInjection` can make a development fixture render correctly even if the production CSS artifact is missing. [Vite setup](https://stylexjs.com/docs/learn/installation/vite/) · [Unplugin](https://stylexjs.com/docs/api/configuration/unplugin/) · [Babel config](https://stylexjs.com/docs/api/configuration/babel-plugin/)
- `useCSSLayers` in the unplugin and `useLayers` in `processStylexRules` support `before`, `after`, and `prefix`. For normal declarations, unlayered rules outrank layered rules. The layer prefix changes layer names. `classNamePrefix` changes generated class names. StyleX 0.19.2 fixed the placement of custom-property rules in layers. The fixture confirmed declarations for the variable group and theme inside layers and a separate dynamic `@property` rule. [Unplugin layers](https://stylexjs.com/docs/api/configuration/unplugin/) · [processStylexRules](https://stylexjs.com/docs/api/configuration/babel-plugin/#processstylexrules) · [Changelog 0.19.2](https://github.com/meta/stylex/blob/main/CHANGELOG.md)
- `SegmentedControl` reads CSS tokens including `var(--space-2)`, `var(--radius-input)`, and existing color tokens. It preserves the caller's `className`, `u-segmented-*` hooks, indicator measurements, keyboard state, and tooltip portal. The stylesheet also targets SVGs and caller-provided tooltip content. [Component](../../../../../packages/ui/src/SegmentedControl.tsx) · [Stylesheet](../../../../../packages/ui/src/segmentedControl.css) · [Existing tokens](../../../../../apps/desktop/src/features/style/tokens.css)

### Inferences

- Keep rules for arbitrary content, child SVGs, resets, `@font-face`, and existing selectors in the stylesheet when the component does not own them. Represent local state through React state, `aria-*`, or `data-*`. Replace cross-element selectors with `stylex.when.*` only when the component controls the marker and the browser targets support it.
- Measure computed values when StyleX and existing CSS both match. Choose layer order based on emitted CSS. For example, place reset and base styles before StyleX, and position utilities according to their intended override behavior. Retain `@scope (.stacki-ui)` for App UI Kit and test it against fixture host CSS. A class prefix reduces class collisions. Check cascade and DOM scope in separate fixtures. [Phase 4 plan](../../../../../docs/flow-builder-migration-plan.md)
- Test fill and hug widths, selected and disabled states, `:hover`, `:focus-visible`, reduced motion, RTL, tooltip portals in a dialog and at the body, and subtree themes. Verify that development and packaged builds load the stylesheet. Use the repository's baseline when comparing gzipped CSS size and rule counts.

### Gaps

- This API research pass did not run Desktop, Studio, or App UI Kit builds. App UI Kit emitter placement of `@layer`, `@scope`, and `@property` in the assembled bundle still needs verification.
