# Flow Builder glossary

Flow Builder is a visual editor for Astro projects. These terms describe the project a person edits and the views through which they edit it.

## Project and source

**Project**

An Astro website together with the source and content files Flow Builder edits.

**Page**

A project document with a route on the site. A dynamic page can represent several rendered routes.

**Layout**

A project component that wraps a page and provides structure around its content.

**Component instance**

A particular use of a project component in a page or in another component. An instance has its own inputs and slot content.

**Slot**

A place in a component definition where its instance supplies child content.

**Page tree**

The editable representation of a page's authored structure, including component instances, elements, text and expressions.

**Source selection**

A selection identified by the authored node and its source location. Multiple rendered instances of a loop can lead back to one source selection.

**Style target**

The selector, inline declaration or supported StyleX binding the Style panel is editing for a selection.

## Editor surfaces

**Desktop**

The installed Flow Builder editor for projects opened from disk.

**Studio**

The Flow Builder web editor for a project, with access and collaboration shared through its host.

**Canvas**

The editor surface that shows a rendered page or component and supports visual selection.

**Design Mode**

The Desktop workspace for arranging preview frames and making visual explorations for a project.

**Preview frame**

One view of a rendered page at a particular viewport in the canvas or Design Mode.

**Component Canvas**

A canvas focused on the definition of a selected component, with context for previewing that component on its own.

**Defaults Canvas**

A canvas focused on the component's insertion defaults, including what an inserted instance receives for props and slots.

**Insertion defaults**

The saved initial props and slot content for a newly inserted component instance.

**Comment pin**

A comment anchored to an element in a rendered preview.

## Content and collaboration

**Collection**

A group of content entries presented together in the CMS editor.

**Collection source**

The project files or external provider from which a collection gets its entries.

**Collaboration room**

The shared editing session for one project document in Studio.

**Draft**

The current editable document state ahead of a saved or published revision.

## Fork maintenance

**Stacki upstream**

The original Stacki repository from which Flow Builder receives selected changes.

**Upstream mapping**

The record of where each upstream path or symbol belongs in Flow Builder after a move, split or replacement.
