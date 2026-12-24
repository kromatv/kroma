# Torznab indexers

External Torznab / Newznab indexers (Jackett, Prowlarr).

A backend-only module: no page, no routes. It contributes `torznab` to the
`tv.kroma.indexer/engine` point, which the indexer module defines and calls for
every indexer row of that kind. Each call carries the row's endpoint: its URL,
API key, categories, and the proxy to take when indexers go through the VPN.

- `caps` reads the endpoint's `t=caps`, and is also the admin's test-connection
  call.
- `search` tries the strongest query the endpoint supports first (a TMDB id,
  then an IMDb id, then a `tvsearch` by season and episode, then free text) and
  moves to the next one when an attempt finds nothing or the endpoint refuses
  it. An endpoint that does not answer at all (no connection, or nothing within
  40 seconds) is not asked again for that search.

Layout: `server/` (Rust backend), `module.json` (manifest), and
`points/tv.kroma.indexer.json`, the pinned contract `server/src/port.rs`
answers and `port/tests/conformance.rs` checks. See `modules/README.md` for the
module authoring guide.
