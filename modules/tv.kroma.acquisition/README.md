# Acquisition

Interactive and manual release search, quality scoring, grab plus import, and the
automatic wanted-list pass.

The backend lives in this module's own `server/` crate (`kroma-acquisition`): the
`kroma::Module`, the admin routes under `/acquisition/`, the `acquisition` point
it answers at `/_port/acquisition/{search,search-now,grab}`, and the jobs behind
the wanted list. It rides on the Downloads engine and the indexers, consuming
`tv.kroma.indexer/{search,db}` and `tv.kroma.torrents/{grab,db}` through the
contracts pinned under `points/`, and `dependencies` the Downloads module
(`tv.kroma.torrents`) because the grab has to land somewhere.

`acquisition` is one of the eight points the CORE calls, so it is bare rather
than namespaced, and nothing but the core may define one. Its contract is
`server/crates/kroma/points/core.json`.

The settings page is the shared `/api/admin/settings?view=acquisition` view.
Disabling the module removes search, grab and the automatic pass, and hides that
page with them.

Its `storage.core` grant is read on the catalog tables plus the user columns the
requester needs, and write on `requests`, `wanted`, `monitored` and
`acq_file_tmdb`.

Layout: `server/` (backend crate), `ui/` (frontend), `locales/` (i18n),
`module.json` (manifest). See `modules/README.md` for the module authoring guide.
