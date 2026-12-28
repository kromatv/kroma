# __NAME__

Modules for KROMA, each in its own folder under `modules/`.

```bash
bun install
bun run kroma create                     # add a module
bun run kroma dev modules/tv.acme.notes  # run one on a KROMA server, and rebuild it on every save
bun run kroma icon modules/tv.acme.notes # draw its icon, in the browser
bun run kroma test                       # the tests of every module, or of the folders you name
bun run kroma check                      # manifests, types, clippy
bun run kroma build                      # every .kmod, into dist/modules
```

`package.json` holds the one version of `@kromatv/sdk` that every module is
built on. `bun run kroma upgrade` moves it.

To share the modules from this repository:
https://kroma.tv/docs/git-registry
