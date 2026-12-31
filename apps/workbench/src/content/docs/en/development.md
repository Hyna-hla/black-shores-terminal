# Local development

The workbench uses Vue 3, TypeScript and Vite. Preview and Maker share an avatar component. Documentation is rendered to HTML at build time.

## Run the workbench

With workspace dependencies installed, run this command from the repository root.

```sh
npm --prefix apps/workbench run dev
```

## Build and check

The build type-checks the app before writing static files to `apps/workbench/dist`. The end-to-end checks read that directory and require a local Chromium-based browser.

```sh
npm --prefix apps/workbench run build
node --test tests/workbench-e2e.test.mjs tests/core-and-maker.test.mjs
```

## Static hosting

Serve the entire `dist` folder over HTTP, preserving the relative `assets` paths. Hash routes such as `#/maker` and `#/docs/maker` work under a subdirectory.
