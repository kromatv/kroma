# qBittorrent engine

qBittorrent's WebUI API as a torrent download engine for the Downloads module.

A backend-only module: no page, no routes, no database. It contributes
`qbittorrent` to the `tv.kroma.torrents/client` point, which the Downloads
module (`tv.kroma.torrents`, under `dependencies`) defines and calls. Being
installed and enabled is what puts qBittorrent in the download-client picker.
Each call carries the client row it is for, so one install serves any number of
qBittorrents.

Its `caps` are `["torrent"]`, with `torrent_file` and `batch_status`:

- `add` takes a magnet, a `.torrent` link, or the `.torrent` file the Downloads
  module fetched, sent base64 (asks up to 16 MiB). The label goes as the
  category, and `download_dir`, when set, as the save path. The download's ref
  is the info hash: the magnet's, the uploaded file's, or else the torrent that
  appears in the category after the add.
- `statuses` polls every download in one call, without file lists. `status`
  polls one, with its files.
- `pause` and `resume` use qBittorrent 5's `stop` and `start`, and the older
  `pause` and `resume` when those answer 404.

It logs in with the row's username and password and keeps the session cookie
in a jar per URL and user, under its data directory (`qbittorrent/`). A 403
logs in again and replays the call once.

Layout: `server/` (backend crate), `module.json` (manifest), and
`points/tv.kroma.torrents.json`, the pinned contract `server/src/port.rs`
answers and `port/tests/conformance.rs` checks. See `modules/README.md` for the guide.
