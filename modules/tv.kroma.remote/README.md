# Remote access

Public HTTPS access: the share / Quick Connect URL plus an optional managed Cloudflare Tunnel (`cloudflared`) connector.

The backend lives entirely in this module's own `server/` crate (`kroma-remote`), built on the `kroma` crate: `RemoteModule`, the managed Cloudflare Tunnel (`cloudflared`) connector it keeps as its state, and two admin routes, `GET` and `PUT /remote`, which both require `settings.manage`. The page calls them through the hooks `kroma check` writes into `ui/src/api.gen.ts`.

Layout: `server/` (backend crate), `ui/` (frontend), `locales/` (i18n), `module.json` (manifest). See `modules/README.md` for the module authoring guide.
