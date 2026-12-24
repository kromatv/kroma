# Remote access

Public HTTPS access: the share / Quick Connect URL, a port the router opens over UPnP, and KROMA's own relay with a KROMA+ licence. A server that already has a Cloudflare Tunnel (`cloudflared`) keeps it until a later version removes it: the page shows its settings only when a token is stored or the connector is on.

The backend lives entirely in this module's own `server/` crate (`kroma-remote`), built on the `kroma` crate: `RemoteModule`, the managed Cloudflare Tunnel (`cloudflared`) connector it keeps as its state, and two admin routes, `GET` and `PUT /remote`, which both require `settings.manage`. The page calls them through the hooks `kroma check` writes into `ui/src/api.gen.ts`.

Layout: `server/` (backend crate), `ui/` (frontend), `locales/` (i18n), `module.json` (manifest). See `modules/README.md` for the module authoring guide.
