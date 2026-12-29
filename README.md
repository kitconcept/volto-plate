<picture>
  <source align="right" width="200" media="(prefers-color-scheme: dark)" srcset="https://kitconcept.com/kitconcept-white.svg">
  <img align="right" width="200" alt="kitconcept, GmbH" src="https://kitconcept.com/kitconcept-black.svg">
</picture>

# Volto Plate.js support

<div align="center">

A Plone and Volto monorepo for experimenting with a Plate-powered Plone content experience.

[![Built with Cookieplone](https://img.shields.io/badge/built%20with-Cookieplone-0083be.svg?logo=cookiecutter)](https://github.com/plone/cookieplone-templates/)

[![PyPI](https://img.shields.io/pypi/v/kitconcept.plate)](https://pypi.org/project/kitconcept.plate/)
[![PyPI - Python Version](https://img.shields.io/pypi/pyversions/kitconcept.plate)](https://pypi.org/project/kitconcept.plate/)
[![PyPI - Plone Versions](https://img.shields.io/pypi/frameworkversions/plone/kitconcept.plate)](https://pypi.org/project/kitconcept.plate/)

[![npm](https://img.shields.io/npm/v/@kitconcept/volto-plate)](https://www.npmjs.com/package/@kitconcept/volto-plate)


[![GitHub contributors](https://img.shields.io/github/contributors/kitconcept/volto-plate)](https://github.com/kitconcept/volto-plate)
[![GitHub Repo stars](https://img.shields.io/github/stars/kitconcept/volto-plate?style=social)](https://github.com/kitconcept/volto-plate)

[![Code analysis checks](https://github.com/kitconcept/volto-plate/actions/workflows/main.yml/badge.svg)](https://github.com/kitconcept/volto-plate/actions/workflows/main.yml)
[![Acceptance tests](https://github.com/kitconcept/volto-plate/actions/workflows/acceptance.yml/badge.svg)](https://github.com/kitconcept/volto-plate/actions/workflows/acceptance.yml)

</div>

> [!WARNING]
> If you reached here and you are not part of the kitconcept team, please refrain from using this package in production.
> This package is in early and heavy development and should be used with caution in production environments.
> We are in the "make it work" phase and we are still figuring out the best way to implement the features we want to provide.
> Therefore, we can't guarantee that the package will be stable or that it will work as expected in all scenarios, and might contain technical debt, bugs, and incomplete features.
> It is subject to breaking changes and incomplete features and we won't support any upgrade step nor breaking change support whatsoever.

It combines:

- a backend package, `kitconcept.plate`
- a frontend add-on, `@kitconcept/volto-plate`
- a demo distribution that wires both sides together

The current project is centered around a dedicated `WikiPage` content type edited with a custom Wiki Editor built from the building blocks provided by Aurora's `@plone/plate`, plus a `Workspace` container type for organizing wiki content.

## Demo

It can be tested in:

https://plate.kitconcept.dev/

and in the kitconcept intranet distribution integration:

https://plone-intranet.kitconcept.dev/

## Vision

This package vision is to provide a new block editor experience for Plone (Wiki Editor), based on the Plate editor and its building blocks, that can be used to create rich content types like wikis, knowledge bases, and other collaborative content experiences.

It leverages the existing Plone and Volto infrastructure, along with the `@plone/plate` library used in Plone Aurora.
It is **not** a replacement for the default blocks editor in Plone Volto, the default blocks editor experience remains in place.
Thus, it does not provide a migration path from the default blocks editor to the new editor, and it does not provide a way to convert existing content from the default blocks editor to the new editor.
It is thought to be used alongside the existing blocks experience, enabling the new editor to be used for specific content types.
It is an experiment to explore new ways of creating and managing content in Plone.

Since it uses `@plone/plate`, while we develop it, we will also contribute to the upstream project and help improve the Plate editor and its building blocks.
However, this entails some considerations that we need to keep in mind as explained in the next section.

## Developing `@kitconcept/volto-plate`

When developing `@kitconcept/volto-plate`, we have to keep in mind the three scenarios that we are dealing with:

### `@plone/plate` development

`@plone/plate`, `@plone/helpers`, `@plone/icons` and `@plone/quanta` are developed in the [Plone Aurora](https://github.com/plone/aurora) repository, and `@kitconcept/volto-plate` installs their npm releases, pinned in `frontend/packages/volto-plate/package.json`.
To upgrade Aurora, bump them together to the versions of the same Aurora release, and check the components shadowed under `src/customizations/@plone/plate` against the new upstream files.
We should avoid changing these packages from volto-plate, only if it makes sense or the feature that we are building will be shared between Aurora and volto-plate.
If we do, the change goes to Aurora first, tested so that it keeps working in Plone Aurora as expected, and released to npm; then we bump the versions here.

### Local development of `@kitconcept/volto-plate`

We are developing `@kitconcept/volto-plate` using the `@plone/plate` library.
We reuse a good amount of code and modules (plugins, UI components, etc) in the libraries, but for some specific features, specially the ones that refer to specific Volto things, we have to implement them in `@kitconcept/volto-plate` and not in the libraries.
We do that by shadowing the libraries modules in the local add-on, or by creating new plugins that work for Volto and uses Volto specifics (API, Redux, etc.).
You can find the shadows in the usual `customizations` folder in the add-on.
We also developed custom plugins for the editor that are specific to the Volto experience, and that are not part of the libraries.

We created a customization of the default Aurora blocks editor: The Wiki Editor, which is a custom editor that uses the building blocks provided by `@plone/plate` and adds some custom plugins and features to provide a better experience for editing `WikiPage` content in Plone Volto.
Its shape (presets and kits) resembles the default Aurora editor for convenience, and shows the way to create a custom editor (both for Volto and Aurora), while reusing the existing building blocks provided by `@plone/plate`.

The backend package `kitconcept.plate` provides the backend support for the frontend add-on, including serializers and deserializers for persisted Plate discussions, and a permission to allow users to edit their own discussion comments.
It also provides the Workspace and WikiPage content types, and the Wiki editor is wired to the WikiPage content type through the `config.settings.PlateEditorContentTypes` setting.

### Integrating `@kitconcept/volto-plate`/`kitconcept.plate` in a project

You can use the add-ons `@kitconcept/volto-plate`/`kitconcept.plate` in your project by installing them as dependencies and configuring them in your Plone project.
This will make the Workspace and the WikiPage content type available in your project, and the Wiki Editor will be used to edit it.
There might be some additional configuration needed to make it work, depending on your project setup and requirements, like the mentions and comments features, which require some additional configuration in the backend and frontend to work properly.
e.g., if you want that the mentions work with a specific set of users (like `collective.person` content types) you should enable this by overriding the services and deserializers in the add-on.

Then we have a three level of customizations in place, each of one applies to a different scenario that allows generalistic set of features to be developed in the libraries, and specific features to be developed in the add-on, and finally project specific features to be developed in the project.

## Releasing `@kitconcept/volto-plate`

We use `repoplone` for that, to release both the backend and frontend parts of the package.
The process already will publish the packages to `pypi.org` and `npmjs.org`.

```bash
uvx repoplone release
```

### Updating `@kitconcept/volto-plate` in your project

Update the `pyproject.toml` and `package.json` on your project to use the latest public release `volto-plate`

## Current feature set

### Content model

- `Workspace`: folderish container for wiki content, images, and files
- `WikiPage`: Plate-powered page type with Volto blocks storage
- example content profile that creates a browsable workspace tree for local development

### Editing experience

- `WikiPage` is registered as a Plate editor content type through `config.settings.PlateEditorContentTypes`
- custom Wiki Editor assembled from Aurora `@plone/plate` kits and plugins
- dedicated title block synced both ways with the Volto metadata title field
- block menu and slash commands for Plate blocks
- Volto-aware slash actions to create new Volto blocks and split the editor into separate Volto blocks
- custom `plateimage` block with width, alignment, and size controls
- image insertion from slash menu, clipboard paste, and drag and drop
- Volto-aware internal and external link handling
- floating toolbar customized for the wiki editor

### Rich text capabilities

- headings, paragraphs, lists, inline marks, alignment, and line-height controls
- code blocks, tables, toggles, table of contents, callouts, and columns
- mentions, comments, discussions, and suggestions
- Markdown and DOCX parsing support

### Content language of tables

What a table calculation reads and writes, the note about skipped cells, and the sorting of a table in the view follow the content language: the language of the page, or the default language of the site for a page without one. They never follow the language of the interface, so a German page reads `1.200,50` and writes "1 übersprungen" also for an editor with an English interface.

- Every editor and renderer the package creates gets the content language: the page editor, the page view, the CSV table block, and both sides of the history diff.
- When the content language is not the language of the interface, the package loads the texts of that language, the one file Volto loads when a visitor switches to it: for a language with a region (`de-at`) the file of the region when the site has one, else the file of the language (`de`). The numbers follow the notation of the full tag.
- The one text the editor writes in the content language is the note of a table calculation ("1 skipped"). A page that has a table that calculates when it is opened waits for the texts, so no stored note is rewritten in another language; while they can't be loaded, the editor says so, and after three tries it says to reload the page. Every other page opens at once. A calculation made there before the texts arrive has its note in the language of the interface until the table is calculated again.
- After a change of the Language field the editor keeps the language before until the new texts are there, so the numbers and the note of a calculation are never in two languages.
- A text is taken from the file of the region where it has one, else from the file of the language, else from the interface.
- The view loads them only for a page with a table that calculates, and doesn't wait for them.
- A new translation is edited in the language it is created in.
- Volto often shows the interface in the language of a page that has one: the server does when the language, or its base language, is one of `supportedLanguages`, and a navigation in the browser does, a moment later, when the tag is one of them exactly. In every other case, and for every page without a language, the interface and the content language can differ.

### History diff

The difference between two versions of a page with a Plate document, in the history of the page (`…/diff?one=1&two=2`). Volto's diff shows nothing for a Plate document, so the package brings its own, computed with `@platejs/diff` and rendered with the read-only renderer of the page view.

- split view with one row per block, and unified view
- changed words are marked as whole words; added, removed, and changed blocks get a label
- a changed setting of a block reads as old and new value, for example "Alignment: Left → Centred" or "Width: Medium → 1180px"
- a link with a changed target shows the old and the new address
- tables: added, removed, and moved rows, and in the split view each side with its own column widths, width, and alignment
- a change of the formatting says what changed in its tooltip, also for screen readers
- a comment is no change: a version made by a comment shows none. Commented text is highlighted; unlike the page view, the diff doesn't know which comments are resolved and highlights them all alike
- suggestions are compared: a suggested word shows as added text with the look of a suggestion, and accepting or rejecting a suggestion shows as a change that says so ("Suggested insertion accepted")
- the labels are translated; German comes with the package

A page has a history when its type keeps versions. The backend package sets that for `WikiPage` and `Workspace`; a site with other Plate content types does it in its own `repositorytool.xml`.

The diff reaches Volto through two shadowed components, `Diff.jsx` and `DiffField.jsx` (`src/customizations/volto/components/manage/Diff`). They take over only for content with a Plate region; fields and content without one keep Volto's diff, except that a date that is not set reads "not set" instead of 1 January 1970.

The code is in `src/components/PlateDiff`. A site whose page view repairs stored values before it renders them does the same for the diff by shadowing `storedValue.ts` there.

### Styles and the block configuration

`theme/typeset.scss` spaces list items by their `data-list-style-type` attribute, in the editor and in the view. `@plone/plate` sets it, like `data-block-type`, only for a block type with an entry in `config.blocks.plateBlocksConfig`. The package registers every native block type of the wiki editor (`src/config/blocks.ts`); a host that removes the entry of `p` loses the space between list items.

### Backend integration

- backend serializers and deserializers for persisted Plate discussions
- permission `kitconcept.plate: Discuss content` for editing own discussion comments
- upgrade steps for the evolving workspace/wiki model

### Blocks for agents (`@blocks-schema`)

Volto's `@blocks-schema` endpoint describes a site's blocks for agents, such as MCP servers, so they can create content. It also says how content stores its blocks, as a document model. A `WikiPage` doesn't store blocks in `blocks`/`blocks_layout`. It stores one Plate document in the `main` region, a `blocks` entry whose `@type` is `plate`. That is the `plone.plate` document model. volto-plate registers it as a `documentModel` utility (`src/config/documentModel.ts`):

- `types()`: the content types that use it, `config.settings.PlateEditorContentTypes`.
- `elements()`: the native elements of the wiki editor, the keys of `config.blocks.plateBlocksConfig`. `@plone/plate`'s `toggle`, which the wiki editor leaves out, isn't listed.
- `blocks()`: the Plone blocks a Plate document can hold, as `ploneBlock` nodes. For now only `plateimage`.

`/<path>/@blocks-schema`, for a `WikiPage`, or `/@blocks-schema?type=WikiPage`, before it exists, returns `document_model: { id: "plone.plate", version: 1 }`, the format of the document (`document`), and its elements, then its blocks, each with a `kind` (`element` or `block`). `/@blocks-schema` alone lists the site's document models in `document_models`.

The docs come from `*.block.md` files. The document and most elements are documented by `@plone/plate`. volto-plate documents the `code_drawing` element (`document_model: plone.plate` in its frontmatter) and the `plateimage` block.

## Repository layout

- `backend/`: Plone package `kitconcept.plate`, site bootstrap, example content, upgrades, and tests
- `frontend/`: Volto workspace used to develop and test the add-on
- `frontend/packages/volto-plate/`: the actual frontend add-on source
- `devops/`: container and stack support files

## Requirements

- `uv`
- `corepack` with `pnpm`
- Node.js `24`
- Python `3.12+`
- `make`
- Docker, if you want the local stack

## Local development

Clone the repository and install both parts:

```sh
git clone git@github.com:kitconcept/volto-plate.git
cd volto-plate
make install
```

`make install` installs the backend, creates the Plone site, installs the frontend workspace, and builds the local frontend dependencies.

Start the services in two terminals:

```sh
make backend-start
make frontend-start
```

The default local URLs are:

- backend: `http://localhost:8080`
- frontend: `http://localhost:3000`

If you need to recreate the Plone site:

```sh
make backend-create-site
```

## Local stack

For a containerized local stack:

```sh
make stack-create-site
make stack-start
```

This starts the demo at `http://volto-plate.localhost`.

## Testing and quality checks

Use the repository Make targets instead of ad-hoc commands.

### Main checks

```sh
make check
make test
```

### Backend

```sh
make backend-test
```

If you need a targeted backend test, use the backend virtualenv:

```sh
cd backend
.venv/bin/pytest tests/path_or_test.py
```

### Frontend

```sh
make frontend-test
```

### Acceptance tests

Acceptance coverage is Playwright-based and lives in `frontend/acceptance/tests`.

Start the backend:

```sh
make ci-acceptance-backend-start
```

Start the frontend in another terminal:

```sh
make acceptance-frontend-dev-start
```

Run the tests:

```sh
cd frontend
pnpm exec playwright test --reporter=list,html
```

## Formatting, linting, and i18n

```sh
make format
make lint
make i18n
```

## Changelog fragments

This repository uses towncrier fragments.

- backend changes: `backend/news/`
- frontend add-on changes: `frontend/packages/volto-plate/news/`
- repo-level changes: `news/`

Fragment types include `breaking`, `feature`, `bugfix`, `internal`, and `documentation`.

## Compatibility and status

- frontend add-on targets Volto `19+`
- backend metadata declares compatibility with Plone `6.1` and `6.2`
- the project is still alpha and the feature set is evolving quickly

## Related readmes

- [backend/README.md](./backend/README.md)
- [frontend/README.md](./frontend/README.md)
