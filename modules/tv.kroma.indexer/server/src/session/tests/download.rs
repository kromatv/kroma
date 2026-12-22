use super::fake_tracker::{FakeTracker, Pages};
use crate::{DownloadTarget, Release};

const LINKED: &str = "\
download:
  selectors:
    - {attribute: href}
    - {selector: a.gone, attribute: href}
    - {selector: a.empty, attribute: href}
    - {selector: 'a.{{ .Config.kind }}', attribute: href}
    - {selector: span.text}
settings: [{name: kind, type: text, label: Kind, default: torrent}]
search: {rows: {selector: tr}}
";

const HASHED: &str = "\
download:
  infohash:
    hash: {selector: td.hash}
    attribute: title
search: {rows: {selector: tr}}
";

fn details_of(base: &str) -> Release {
    Release {
        title: "Dune 2".into(),
        details_url: Some(format!("{base}t/1")),
        ..Release::default()
    }
}

fn resolved(definition: &str, pages: Pages) -> Result<DownloadTarget, String> {
    let tracker = FakeTracker::serving(pages);
    let (session, _dir) = tracker.session(definition);

    session
        .resolve_download(&details_of(&tracker.base))
        .map(|target| match target {
            DownloadTarget::TorrentUrl(url) => {
                DownloadTarget::TorrentUrl(url.replace(&tracker.base, "https://site/"))
            }
            magnet => magnet,
        })
        .map_err(|e| e.to_string())
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn the_first_selector_that_holds_a_value_is_the_download() {
    let target = resolved(
        LINKED,
        &[(
            "GET /t/1",
            "<a class=empty href=''></a><a class=torrent href='/dl/1.torrent'></a><span class=text>x</span>",
        )],
    );

    assert_eq!(
        target,
        Ok(DownloadTarget::TorrentUrl(
            "https://site/dl/1.torrent".into()
        ))
    );
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_selector_with_no_attribute_reads_the_text_of_what_it_finds() {
    let target = resolved(
        LINKED,
        &[("GET /t/1", "<span class=text>magnet:?xt=urn:btih:AB</span>")],
    );

    assert_eq!(
        target,
        Ok(DownloadTarget::Magnet("magnet:?xt=urn:btih:AB".into()))
    );
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn an_infohash_on_the_page_becomes_a_magnet() {
    let target = resolved(
        HASHED,
        &[(
            "GET /t/1",
            "<table><tr><td class=hash title=ABC>x</td></tr></table>",
        )],
    );

    assert_eq!(
        target,
        Ok(DownloadTarget::Magnet(
            "magnet:?xt=urn:btih:ABC&dn=Dune%202".into()
        ))
    );
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_page_that_holds_no_download_is_an_error() {
    let nothing = "download selectors matched nothing on the details page".to_string();

    assert_eq!(resolved(LINKED, &[]), Err(nothing.clone()));
    assert_eq!(resolved(HASHED, &[]), Err(nothing.clone()));
    assert_eq!(
        resolved(
            HASHED,
            &[("GET /t/1", "<table><tr><td class=hash>x</td></tr></table>")]
        ),
        Err(nothing)
    );
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_release_with_no_page_to_read_says_so() {
    let tracker = FakeTracker::serving(&[]);
    let (session, _dir) = tracker.session(LINKED);

    let refused = session.resolve_download(&Release::default()).unwrap_err();

    assert_eq!(
        refused.to_string(),
        "no details page to resolve the download from"
    );
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_release_without_a_page_of_its_own_is_read_at_its_link() {
    let tracker = FakeTracker::serving(&[("GET /t/2", "<a class=torrent href='magnet:?a'></a>")]);
    let (session, _dir) = tracker.session(LINKED);
    let release = Release {
        link: Some(format!("{}t/2", tracker.base)),
        ..Release::default()
    };

    let target = session.resolve_download(&release).unwrap();

    assert_eq!(target, DownloadTarget::Magnet("magnet:?a".into()));
}

fn without_a_rule(release: &Release) -> Result<DownloadTarget, String> {
    let tracker = FakeTracker::serving(&[]);
    let (session, _dir) = tracker.session("search: {rows: {selector: tr}}");

    session.resolve_download(release).map_err(|e| e.to_string())
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_magnet_is_the_download_whatever_else_the_release_has() {
    let release = Release {
        magnet: Some("magnet:?a".into()),
        link: Some("https://site/1.torrent".into()),
        ..Release::default()
    };

    let target = without_a_rule(&release);

    assert_eq!(target, Ok(DownloadTarget::Magnet("magnet:?a".into())));
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_link_is_the_download_when_the_definition_has_no_rule() {
    let release = Release {
        link: Some("https://site/1.torrent".into()),
        ..Release::default()
    };

    let target = without_a_rule(&release);

    assert_eq!(
        target,
        Ok(DownloadTarget::TorrentUrl("https://site/1.torrent".into()))
    );
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_release_with_nothing_to_grab_is_an_error() {
    let refused = without_a_rule(&Release::default());

    assert_eq!(
        refused,
        Err("release has no magnet, link, or download rule".into())
    );
}
