# __NAME__

Modules for KROMA, each in its own folder under `modules/`.

```bash
bun install
bunx kroma create                     # add a module
bunx kroma dev modules/tv.acme.notes  # run one on a KROMA server, and rebuild it on every save
bunx kroma icon modules/tv.acme.notes # draw its icon, in the browser
bunx kroma test                       # the tests of every module, or of the folders you name
bunx kroma check                      # manifests, types, clippy
bunx kroma build                      # every .kmod, into dist/modules
```

`package.json` holds the one version of `@kromatv/sdk` that every module is
built on. `bunx kroma upgrade` moves it.

To share the modules from this repository:
https://kroma.tv/docs/git-registry
