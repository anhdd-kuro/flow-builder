---
name: flow-builder-stylex
description: Use for Flow Builder Phase 4, the CSS-to-StyleX migration of the shared React UI, or debugging StyleX output in Desktop Vite, Studio esbuild and demo, and the embedded App UI Kit. Covers typed theme tokens, cascade, variants, CSS extraction, and release verification.
---

# StyleX for Flow Builder

Read the [StyleX research reference](references/research.md) when choosing APIs, designing themes, changing build configuration, or debugging generated CSS. Check the package versions in the lockfile against the documentation and fixture results before applying a configuration.

## Pilot scope

- Start with Phase 4 in `docs/flow-builder-migration-plan.md` and `packages/ui/src/SegmentedControl.tsx`. Trace the component's callers, the classes used by behavior and tests, and how Studio assembles the shared source.
- Preserve props, semantics, keyboard controls, class hooks with active callers, and global CSS during the pilot. Review resets, tokens, responsive rules, tooltips, and positioning before migrating each part. Check the App UI Kit entry to confirm whether it uses a given component from `packages/ui`.
- Limit changes to the Flow Builder UI. Astro source editing, the parser, and the website Style Panel belong to Phase 5.

## Authoring styles and themes

- Declare `stylex.create` at module scope using values the compiler can analyze. Pass base styles, variants, and overrides to `stylex.props` in that order. Merge `className` and `style` at the render site to preserve class hooks, inline positioning, and custom properties. Use computed styles to check interactions among shorthands, longhands, and existing stylesheets.
- Name theme tokens by UI role and use named exports from `*.stylex.ts`. Keep existing CSS tokens where the pilot needs to match the current theme. For new StyleX tokens, use `stylex.defineVars` for theme-dependent values and apply themes from `stylex.createTheme` at a common DOM ancestor. Check partial overrides, nested themes, tooltips rendered through portals, and OS theme changes. Studio targets Safari 16.4, so use a media query for Auto mode or provide a fallback for `light-dark()`.
- Use property-constrained `StyleXStyles` or a variant union for supported component customization. Keep global resets and any cross-component selectors the pilot still needs in CSS. Keep values measured from the DOM inline or pass them through an explicit dynamic style argument. Use generated class hashes and `data-style-src` for diagnostics.

## Build and verification

1. **Desktop.** Put the `@stylexjs/unplugin` Vite adapter before the React plugin. Check the CSS entry, CSS on first load in dev, Fast Refresh, production CSS assets, and Electron's asset loading with a relative base path.
2. **Studio.** Check the shared client configuration, esbuild plugin order, and demo entry. With adapter 0.19.2, explicitly test `metafile: true`, an imported CSS entry, `treeshakeCompensation: true`, CSS written to disk, and the process working directory. Confirm the built HTML loads the expected CSS asset. Test an artifact installed outside the workspace using only its packaged vendor files and declared dependencies.
3. **App UI Kit.** Check `apps/desktop/scripts/build/appUiKitSource.mts`. With esbuild adapter 0.19.2, a fixture built with `write: false` returned only the imported CSS in `outputFiles`. Once a Kit component uses StyleX, verify the extraction path before shipping it. Check `@scope (.stacki-ui)`, token values inside the scope, host styles on elements with the same generated class outside it, and the embed CSS contract.
4. **Behavior.** Inspect computed styles for default, hover, focus-visible, selected, and disabled states, both color schemes, and relevant breakpoints. Confirm the generated CSS contains both the atomic declarations and definitions for every StyleX custom property they reference. Check console output, class hooks, asset size, and existing tests before migrating more components.
