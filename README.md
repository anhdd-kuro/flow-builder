# Flow Builder

Visual Builder for Astro.

A shared visual editor for [Astro](https://astro.build): desktop apps for Mac, Windows, and Linux, and a project-owned Studio hosted on Cloudflare.

Flow Builder is an MIT-licensed fork of [Stacki by Timothy Ricks](https://github.com/flowtricks/stacki). See [LICENSE](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).

## Features

- **Pages** — browse every page in `src/pages`, create new pages (including nested routes like `blog/post-1`), and delete pages.
- **Layouts** — choose which layout from `src/layouts` wraps each page, and edit the layout's props (e.g. `title`).
- **Components** — every component in `src/components` appears in the palette. Drag one into the page structure (or double-click to append), drag to reorder, click ✕ to remove.
- **Props** — the props panel reads each component's `interface Props` / `Astro.props` destructure and generates typed fields (text, number, checkbox). Defaults are shown as placeholders.
- **Live preview** — the app runs `astro dev` for the opened project and embeds it. Edits are auto-saved (300 ms debounce), so Astro's hot reload updates the preview as you type.
- **Git & GitHub** — the branch chip in the title bar shows the current branch and dirty state. From its dropdown you can switch branches, create branches, commit, push, or publish a brand-new repo to GitHub (via the `gh` CLI).
- **Tell an AI what's selected** — **⇧⌘C** copies whatever the canvas has selected as the trail of `file:line-range` pointers that leads to it: the page, each component drilled into on the way down, then the node itself. Paste that into Claude Code or any AI chat that can read the project and it knows exactly which markup you mean.
- **Code fallback** — pages with markup too complex for the visual model open in a code editor instead, still with live preview.
- **Open links** — a `stacki://open?repo=…` link or button in your own tool, a web page or a terminal opens a project in Desktop, always after a confirmation; **Git panel → ⋯ → Copy open link** makes one for the open project ([docs/deep-links.md](docs/deep-links.md)).
- **New project** — "Start from Lumos" or "Start from Astro" creates a named site with the framework's own scaffolder and installs its dependencies for you.

## Running in development

Use Node.js 22.19 or newer and the pnpm version pinned in [package.json](package.json).
Run these commands from the workspace root.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` starts Vite with renderer hot reload and launches Electron against it.

To run against a production build of the UI:

```bash
pnpm start
```

## Shared Studio source

`apps/desktop/` holds the canonical editor in `src/`, `shared/`, and `electron/`.
`apps/studio/` contains collaboration, Cloudflare hosting, and browser transport adapters.
The workspace packages in `packages/core`, `packages/editor`, and `packages/ui`
own the page contract, stylesheet write pipeline, and segmented control.
`pnpm studio:build` generates `apps/studio/vendor/stacki` from the canonical editor and
its Studio adapters and shared packages before building. Native filesystem writes stay in Electron.
Hosted writes go through the authenticated Cloudflare Container draft.

The desktop installation uses its own editor version for every project it opens.
Each website can separately pin and customize its hosted Studio source. Releases
are opt-in per website and replace all Studio customizations while retaining the
website, deployment configuration, secrets, and drafts. See
[Studio releases and updates](apps/studio/docs/releases.md).

```sh
npm --prefix apps/studio/test/fixtures/site ci --ignore-scripts
pnpm studio:dev
pnpm test                  # both apps' strict checks and test suites
pnpm check:changed         # routes changed files to their package checks
pnpm studio:release        # versioned source bundle
```

The workspace has one `pnpm-lock.yaml`. The Studio release bundle also carries
an npm manifest and lockfile so a website can install Studio with `npm ci`
outside the workspace. Both artifacts use the Desktop package version and the
fork's release feed.

## Packaging installers

If you're building for yourself or from a fork, use the unsigned build — it
needs no Apple Developer account and no certificates:

```bash
pnpm dist:mac:unsigned   # .dmg + .zip, no signing (build on macOS)
pnpm dist:win            # NSIS installer (build on Windows)
pnpm dist:linux          # x64 .AppImage + .deb (build on Linux)
```

Output lands in `apps/desktop/release/`. macOS will warn the first time you open an
unsigned build; right-click the app and choose Open to get past Gatekeeper.

The signed variants are for maintainers with the release certificates:

```bash
pnpm dist:mac   # requires a Developer ID cert + notarization credentials
```

## Releases

Desktop updates and the Studio catalog use [Flow Builder GitHub Releases](https://github.com/anhdd-kuro/flow-builder/releases).
The upstream release and npm publish workflows are inactive in the fork. Until
the fork has its own release credentials and publishing workflows, use the local
packaging commands above and `pnpm studio:release` for a Studio source bundle in
`apps/studio/release/`.

Flow Builder continues to read `.stacki/` metadata and handle `stacki://` links.
If both apps are installed, the operating system chooses which app handles that
scheme. The Stacki Marketplace and GitHub connection broker still use their
upstream endpoints. Flow Builder Desktop has no usage-count endpoint.

## Linux installation

Build the `.deb` or `.AppImage` with `pnpm dist:linux` on an x86-64 Linux machine.
The candidate workflow builds the native terminal on Ubuntu 22.04 and tests
installed packages on Ubuntu 22.04 and 24.04.

On Ubuntu or Debian, install the `.deb` with your package manager:

```bash
sudo apt install ./apps/desktop/release/flow-builder_VERSION_amd64.deb
```

Replace `VERSION` with the package version. Open Flow Builder from the application
menu or run `flow-builder`. The installer configures Chromium's sandbox helper, including
on Ubuntu 24.04. Updates use the same in-app update menu and may request your
administrator password to replace the installed package.

For other compatible glibc-based distributions, make the AppImage executable
and launch it:

```bash
chmod +x apps/desktop/release/Flow-Builder-VERSION.AppImage
./apps/desktop/release/Flow-Builder-VERSION.AppImage
```

Keep it in a writable folder so automatic updates can replace it. AppImages
need FUSE 2 and permission to create unprivileged user namespaces. On systems
that restrict those namespaces, use the Debian package where supported.
Chromium's sandbox remains enabled in both formats. Linux desktops need X11
or XWayland; native Wayland and ARM64 packages are not currently tested.

Building from source on Linux additionally needs Python 3, make, and a C++
compiler for `node-pty` (`sudo apt install build-essential python3` on Ubuntu).
Use Node.js 22.19 or newer to build the workspace. Build installers on Linux itself so
the terminal contains a Linux native module, rather than a Mac or Windows binary.

The install script backports the temporary-keychain password fix from
[electron-builder #10172](https://github.com/electron-userland/electron-builder/pull/10172)
to the locked builder version. This keeps signing working on current macOS
runners without changing the certificate credentials. Remove the backport when
upgrading to a builder version that includes the fix.

Signing and notarization credentials live in GitHub Actions secrets. They
are never in this repository, and GitHub does not expose them to workflows
triggered from forks — so a fork can build and run everything here, but
cannot produce a build signed with the official identity. That's intended.

If you fork this and publish your own builds, change `build.appId` and
`build.publish` in `apps/desktop/package.json` to your own identifiers so your releases
don't collide with the official update feed.

## Contributing

Issues and pull requests are welcome. A few notes:

- `pnpm dev` starts day-to-day development without credentials.
- Please don't add workflows that use `pull_request_target`, or any workflow
  that exposes secrets to code from a fork.
- Report security issues privately to the maintainer rather than opening a
  public issue.

## Verification and validation

A lean, nothing-required plan for stronger real-app verification is in [`docs/verification/`](./docs/verification/README.md). It is a proposal; none of it is built and none of it blocks a change.

## Requirements for working on a site

- Node.js 18+ and npm (the app shells out to `npm install` / `astro dev` for opened projects)
- `git` for version control features
- [GitHub CLI](https://cli.github.com) (`gh`), authenticated via `gh auth login`, for "Publish to GitHub"

## How editing works

Pages are parsed into a simple model: optional layout wrapper + a flat list of
self-closing component instances with props. The editor writes that model back
as clean `.astro` source. Pages containing arbitrary HTML, expressions, or
nested children fall back to the built-in code editor — nothing is ever
rewritten destructively.

## Repository layout

- `apps/desktop/` holds the Electron main process, renderer, shared contracts,
  resources, tooling, and tests. The renderer keeps its layers and feature
  folders under `src/`. [Directory map](docs/codebase.md#directory-map)
- `apps/studio/` holds the web editor, server, preview integration, and Cloudflare deployment.
- `packages/create-stacki/` builds the `create-flow-builder` installer for existing Astro sites.
- Root package scripts route common commands to the relevant workspace app.

## Build output

`pnpm build` writes the Electron runtime, contracts, and Vite renderer under
`apps/desktop/dist/`. `pnpm studio:build` writes the web app under `apps/studio/dist/`.
`pnpm dev` rebuilds the Electron runtime and serves the renderer through Vite.
Use `pnpm build:clean` to remove generated Desktop output. `pnpm test` performs
the clean build before running the full gate.
