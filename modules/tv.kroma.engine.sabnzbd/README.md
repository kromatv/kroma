# SABnzbd engine

SABnzbd as a Usenet download sub-engine for the Downloads module.

A backend-only capability module: no page, no routes. It answers the
`tv.kroma.torrents/client` point with `caps` of `["usenet"]`, so a grab whose
release is an NZB goes to it. It takes a URL and an API key, reports SABnzbd's
repair and unpacking as `processing`, and a job SABnzbd gave up on as `failed`.
Repair and unpacking stay SABnzbd's, so the importer finds plain video files.

SABnzbd files a job in its category's folder. The label goes as the category
(`kroma`, or SABnzbd's default `*` when there is none). Its API takes no folder
per job, so the module ignores the `download_dir` of an `add`.

Its completed folder has to be one KROMA can read: add it under Admin >
Acquisition > Download folders, as KROMA sees it. When SABnzbd runs in another
container and reports it by another path, name both paths in the client under
Admin > Downloads.

`tests/real_sabnzbd.rs` drives the engine against a running SABnzbd and is
ignored by default. It needs `KROMA_TEST_SABNZBD_URL`, `KROMA_TEST_SABNZBD_KEY`,
and `KROMA_TEST_NZB_BASE`: a URL serving `good.nzb`, whose article the news
server holds, and `missing.nzb`, whose article it does not. Run it with `cargo
test --test real_sabnzbd -- --ignored`.

Layout: `server/` (backend crate), `module.json` (manifest), and
`points/tv.kroma.torrents.json`, the pinned contract `server/src/port.rs`
answers and `port/tests/conformance.rs` checks. See `modules/README.md` for the guide.
