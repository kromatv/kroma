# Transmission engine

Transmission's RPC as a torrent download engine for the Downloads module.

A backend-only module: no page, no routes, no database. It contributes
`transmission` to the `tv.kroma.torrents/client` point, which the Downloads
module (`tv.kroma.torrents`, under `dependencies`) defines and calls. Being
installed and enabled is what puts Transmission in the download-client picker.
Each call carries the client row it is for, so one install serves any number of
daemons.

Its `caps` are `["torrent"]`: it takes a magnet or a `.torrent` link, never the
file itself, and it does not serve `statuses`, so the Downloads module polls
one download at a time.

- `add` sends the link with the label, and `download_dir` when set. A daemon
  older than Transmission 4 refuses `labels`, so the add is sent again without
  them. The download's ref is the info hash Transmission answers, for a new
  torrent or one it already held.
- `status` reads a stopped torrent as `completed` once it is whole and `paused`
  before, and any torrent with an error string as `error`.

It calls `<url>/transmission/rpc`, adding the path when the URL lacks it, with
basic auth when the row has a username. It keeps the session id from
Transmission's 409 handshake and replays the refused call once.

Layout: `server/` (backend crate), `module.json` (manifest), and
`points/tv.kroma.torrents.json`, the pinned contract `server/src/port.rs`
answers and `port/tests/conformance.rs` checks. See `modules/README.md` for the guide.
