# StyleX adoption reports from X, Reddit, and GitHub

Sources checked on 2026-12-07. These notes draw on reports from the teams that adopted StyleX, GitHub discussions, and direct Reddit comments. The web reader could not open X pages. The public X embed JSON endpoint (`cdn.syndication.twimg.com/tweet-result`) exposed the posts' text, accounts, and UTC dates, which were cross-checked against the original articles or discussions.

## Migrating while preserving UI behavior

### Takeaway

Establish token and composition conventions first. Migrate components with few dependencies one at a time, verify interaction states in the rendered UI, and keep a clear place for specialized CSS.

### Cited findings

- Linear engineer Kenneth Skovhus reported on 2026-06-23 that codemods and agents handled most repetitive work and that difficult hover states still needed human review. On 2026-08-27, Linear announced that it had completed its migration from styled-components. [Kenneth Skovhus on X](https://x.com/kenneth_skovhus/status/2069420789166727327), [Linear announcement on X](https://x.com/linear/status/2092965309992861994).
- Linear's 2026-08-26 postmortem describes defining variables, constants, and primitives first, letting both styling systems coexist, then migrating leaf components. The team used deterministic codemods with regression tests, compared the rendered UI and CSS before and after, and identified hover states, theme branches, and layout as areas prone to regressions. Linear kept CSS Modules for global selectors and third-party DOM. [Linear engineering postmortem](https://linear.app/now/styling-linear-for-the-future-stylex), [Kenneth Skovhus's codemod](https://github.com/skovhus/styled-components-to-stylex-codemod).
- Linear linted for JSX spreads that could overwrite `className` and `style`. It used a cross-file checker for component `sx` props and for overrides that dropped conditional styles. The team also tracked pending migrations and warned on new uses of styled-components. The post describes tools Linear built for its own codebase. [Linear engineering postmortem](https://linear.app/now/styling-linear-for-the-future-stylex#enforcing-stylex-at-scale).

### Inferences

- In Flow Builder, pilot a leaf component with light and dark modes, focus and disabled states, and existing CSS dependencies. Capture its rendered UI or compare computed styles across themes and input states. Use the same fixture to test composition and a production browser build.
- Check which classes and DOM attributes existing stylesheets, libraries, and tests rely on. Keep cross-element selectors, resets, and integration styles in their existing scopes. Try token unions and the existing TypeScript and ESLint checks before considering a dedicated checker.

### Gaps

- Linear migrated from runtime CSS-in-JS. Flow Builder starts with plain CSS. Linear's CPU and timing results describe its own workload. Measure emitted CSS and JavaScript, startup, and interaction in Flow Builder during the pilot.

## Organizing styles and themes for people and agents

### Takeaway

Name tokens by role and limit component customization to supported extension points. Group StyleX objects by purpose where grouping makes the source easier to read.

### Cited findings

- Emil Widlund wrote on 2026-06-16 about Polar's Orbit experiment with type-checking to reject values outside the design system. Polar turned the keys declared through `stylex.defineVars` into unions of values accepted by its `Box` and `Text` primitives. Semantic colors switch between light and dark through CSS `light-dark()`. Polar used CI lint checks for some conventions and migrated files incrementally while Tailwind remained in use. The team described its results as early observations and continued adding tokens to fill gaps in the set. [Emil Widlund on X](https://x.com/emilwidlund/status/2066804861325217948), [Polar engineering article](https://polar.sh/blog/orbit-llm-safe-design-system).
- Linear used `defineVars` to expose tokens to components. For themes computed dynamically per subtree, Linear used a custom `ThemeProvider` that derived the generated CSS custom property names and inserted CSS at runtime. Portals outside the subtree also needed the appropriate theme. Evaluate the `createTheme` API before adopting Linear's dynamic solution. [Linear postmortem](https://linear.app/now/styling-linear-for-the-future-stylex), [StyleX theme documentation](https://stylexjs.com/docs/learn/theming/creating-themes/).
- On 2024-06-06, Zaydek reported using a small VS Code extension to fold `stylex.create` and `stylex.keyframes` regions. In GitHub Discussion #599, maintainer Naman Goel confirmed that the two specific examples, one large map and several maps named by section, produced the same CSS. [Zaydek on X](https://x.com/username_ZAYDEK/status/1798661847719280724), [StyleX Discussion #599](https://github.com/meta/stylex/discussions/599).

### Inferences

- Role-based tokens such as `surfacePanel`, `textSecondary`, and `focusRing` make theme changes easier to review and extend than local color names. Use typed primitives when the component needs a closed set of choices. Preserve semantic elements and existing accessibility behavior.
- Keep a consistent mapping from tokens to the variables in use while both styling systems coexist. When selecting a theme scope, test the root, nested themes, and UI rendered through portals. Each document or iframe needs its own stylesheets.

### Gaps

- Polar's token restrictions come from its primitive API and lint rules. The StyleX API still accepts valid CSS properties and values outside the token set through `stylex.create`. Check contrast, semantics, and layout on the rendered UI.
- Compiler-generated atomic class and custom property names can depend on configuration and module resolution paths. Linear's article describes a specialized runtime integration. A DOM-to-source contract for the Flow Builder editor still needs separate evidence.

## Testing development builds and release artifacts

### Takeaway

Use community reports to choose test cases. Pin the configuration and versions and run tests through actual entry points, including dependencies installed outside the workspace, the release build pipeline, and lazy module timing.

### Cited findings

- In early 2025, a Reddit commenter shared a `package.json` using StyleX `0.9.3` with `@stylexswc/rs-compiler` and reported using Tailwind for Lexical theming in the same Next.js app. The comment now shows a deleted account. Another commenter described difficulties with SWC and documentation around the time StyleX first went open source. Both reports reflect specific setups at the time. The current installation guide has separate entries for Next.js, Vite, and esbuild. [Reddit comment about Next.js and Lexical](https://www.reddit.com/r/reactjs/comments/1hsxiv0/comment/m590aig/), [Reddit comment about the early rollout](https://www.reddit.com/r/reactjs/comments/18irg9e/comment/kwzkj14/), [StyleX installation guide](https://stylexjs.com/docs/learn/installation/).
- In Discussion #952 in February 2025, a community Vite plugin user reported that `stylex.create` could not resolve a token exported from a workspace subpath. The maintainer explained that the compiler needs to resolve the file that calls `defineVars` and suggested absolute alias paths for that setup. The reporter said the initial suggestion still failed in the reproduction repository. [StyleX Discussion #952](https://github.com/facebook/stylex/discussions/952).
- Meta's Astryx wiki explains that workspace symlinks, Vite dependency optimization, dependency hoisting, and Lightning CSS targets can make an internal example behave differently from an app installed from a tarball. The team tests outside the monorepo and verifies actual CSS and theme behavior, including custom properties, `color-scheme`, CSS layers, and overrides. [Astryx testing wiki](https://github.com/meta/astryx/wiki/Testing-Example-Apps), [Astryx distribution wiki](https://github.com/meta/astryx/wiki/Distribution).
- GitHub issue #1889 reproduces an unchanged CSS hash after a StyleX-only edit with `cssCodeSplit: false`, unplugin `0.19.0`, and Vite `8.3.0`. Issue #1919 reproduces missing styles when a lazy-loaded module evaluates during development with unplugin `0.19.1` and Vite `8.3.1`. Both issues were open when checked. The npm `latest` tag for unplugin resolved to `0.19.2`. [Issue #1889](https://github.com/meta/stylex/issues/1889), [issue #1919](https://github.com/meta/stylex/issues/1919), [npm registry](https://registry.npmjs.org/@stylexjs%2funplugin/latest).

### Inferences

- Test a token from a shared package using the actual import in Desktop, Studio in the workspace, and standalone Studio built from the release artifact. Verify in a browser that the built consumer receives the stylesheet and resolves the token. TypeScript and workspace build checks provide additional coverage.
- If using unplugin, test a cold start of a lazy-loaded part of the UI that measures layout on mount. Then run two production builds differing in one StyleX declaration. Verify that the asset URL or manifest resolves to the correct CSS after the edit. The reported issues inform test selection. Results depend on Flow Builder's bundlers and pinned versions.

### Gaps

- This research did not run a Flow Builder fixture. The Reddit comments provide self-reported experiences and leave failure rates and broader community conclusions unknown. X verification covered the original posts through the public embed JSON. Replies were outside the review scope.
