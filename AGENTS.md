# Flow Builder agent instructions

Flow Builder edits Astro projects through an Electron Desktop app and the Studio web editor. Both work with the project's source. Safety, performance and developer experience guide implementation, in that order.

## Work in this repository

- Run workspace commands from the root with pnpm. Desktop source, runtime and test paths such as `src/`, `electron/`, `shared/`, `scripts/` and `test/` are relative to `apps/desktop/`.
- Keep features small and organized around what changes together. Preserve working behavior and improve UX, developer experience and accessibility within the requested scope. State why a non-obvious decision matters.
- Parse untrusted input at the boundary. Make invalid states unrepresentable and unexpected failures visible. Never impose fixed limits on user project content. Bound work by the input or by a real external limit.
- Proceed with reversible changes within the request. Ask a focused question through the available question tool when missing information changes the outcome. Delegate independent work in parallel when the runtime permits it.
- Reply in the user's language, lead with the result and use the established terms in the glossary.

## Approval and verification

- Human approval is required to change these instructions and their standards references, lint or compiler configs, gate and hook scripts and configs, or the shared Core limits. The [enforcement map](docs/enforcement.md) names the protected paths. Keep required checks enabled.
- Run `pnpm run check:changed` before finishing. Run the affected behavior tests, inspect the relevant runtime or artifact, and report the evidence and unverified surfaces.
- Update the upstream path and symbol mapping in the same change when upstream-owned code moves or changes owner. Check the Studio source inventory for vendored code.

## References

Numbered rule references in tooling and diagnostics point to the coding standards below.

| Read | When |
| --- | --- |
| [Coding standards](.agents/CODING_STANDARDS.md) | Writing or reviewing TypeScript, boundaries, state or module structure |
| [Verification](.agents/VERIFICATION.md) | Choosing checks, editing contracts or validating release behavior |
| [UI standards](.agents/UI_STANDARDS.md) | Editing a Desktop, Studio or demo interface |
| [Project conventions](.agents/PROJECT_CONVENTIONS.md) | Editing workspace layout, project metadata or upstream-owned code |
| [Glossary](GLOSSARY.md) | Naming a product concept or discussing editor behavior |
| [Repository skills](.agents/skills/) | Following a task-specific workflow |
