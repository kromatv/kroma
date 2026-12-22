use super::super::test_support::{cat_def, cfg};
use super::*;

#[test]
fn int_parsing_strips_non_digits() {
    assert_eq!(parse_int("1,234"), Some(1234));
    assert_eq!(parse_int("12 seeders"), Some(12));
    assert_eq!(parse_int("none"), None);
    assert_eq!(parse_int(""), None);
}

#[test]
fn to_release_maps_every_field() {
    let def = cat_def();
    let cfg = cfg("https://site.to/");
    let mut r: HashMap<String, String> = HashMap::new();
    r.insert("title".into(), "Cool.Movie.2020.1080p".into());
    r.insert("details".into(), "/torrent/42".into());
    r.insert("download".into(), "/dl/42.torrent".into());
    r.insert("size".into(), "1.5 GB".into());
    r.insert("seeders".into(), "1,024".into());
    r.insert("leechers".into(), "12".into());
    r.insert("grabs".into(), "5".into());
    r.insert("category".into(), "100".into());
    r.insert("imdbid".into(), "0133093".into());
    r.insert("tmdbid".into(), "603".into());
    r.insert("date".into(), "2020-01-02".into());
    r.insert("infohash".into(), "DEADBEEF".into());
    r.insert("downloadvolumefactor".into(), "0.5".into());
    r.insert("uploadvolumefactor".into(), "1".into());

    let rel = to_release(&def, &cfg, &r);
    assert_eq!(rel.title, "Cool.Movie.2020.1080p");
    assert_eq!(
        rel.details_url.as_deref(),
        Some("https://site.to/torrent/42")
    );
    assert_eq!(rel.link.as_deref(), Some("https://site.to/dl/42.torrent"));
    assert_eq!(rel.magnet, None);
    assert_eq!(rel.size_bytes, Some(1_610_612_736));
    assert_eq!(rel.seeders, Some(1024));
    assert_eq!(rel.leechers, Some(12));
    assert_eq!(rel.grabs, Some(5));
    assert_eq!(rel.categories, vec![2040]);
    assert_eq!(rel.imdb_id.as_deref(), Some("tt0133093"));
    assert_eq!(rel.tmdb_id, Some(603));
    assert_eq!(rel.published_at.as_deref(), Some("2020-01-02"));
    assert_eq!(rel.info_hash.as_deref(), Some("DEADBEEF"));
    assert_eq!(rel.download_volume_factor, Some(0.5));
    assert_eq!(rel.upload_volume_factor, Some(1.0));
    // No explicit guid: falls back to the details URL.
    assert_eq!(rel.guid, "https://site.to/torrent/42");
}

#[test]
fn to_release_download_magnet_and_guid_fallbacks() {
    let def = cat_def();
    let cfg = cfg("https://site.to/");

    // A magnet in `download` lands in `magnet`, never `link`.
    let mut r: HashMap<String, String> = HashMap::new();
    r.insert("title".into(), "Only Title".into());
    r.insert("download".into(), "magnet:?xt=urn:btih:ABC".into());
    let rel = to_release(&def, &cfg, &r);
    assert_eq!(rel.magnet.as_deref(), Some("magnet:?xt=urn:btih:ABC"));
    assert_eq!(rel.link, None);
    // No guid + no details: guid falls back to the title.
    assert_eq!(rel.guid, "Only Title");
    // Unmapped/empty category -> no categories.
    assert!(rel.categories.is_empty());

    // Explicit guid wins; an already-tt imdbid is not double-prefixed; an
    // explicit `magnet` key is kept when `download` is also a magnet.
    let mut r2: HashMap<String, String> = HashMap::new();
    r2.insert("title".into(), "T".into());
    r2.insert("guid".into(), "the-guid".into());
    r2.insert("magnet".into(), "magnet:?xt=urn:btih:KEEP".into());
    r2.insert("download".into(), "magnet:?xt=urn:btih:OTHER".into());
    r2.insert("imdbid".into(), "tt42".into());
    let rel2 = to_release(&def, &cfg, &r2);
    assert_eq!(rel2.guid, "the-guid");
    assert_eq!(rel2.magnet.as_deref(), Some("magnet:?xt=urn:btih:KEEP"));
    assert_eq!(rel2.imdb_id.as_deref(), Some("tt42"));
}

#[test]
fn to_release_download_absolute_url_kept() {
    let def = cat_def();
    let cfg = cfg("https://site.to/");
    let mut r: HashMap<String, String> = HashMap::new();
    r.insert("title".into(), "T".into());
    r.insert("download".into(), "https://cdn.example/x.torrent".into());
    let rel = to_release(&def, &cfg, &r);
    assert_eq!(rel.link.as_deref(), Some("https://cdn.example/x.torrent"));
}

#[test]
fn to_release_synthesizes_magnet_from_infohash_for_public() {
    let mut def = cat_def();
    def.kind = "public".into();
    let cfg = cfg("https://tpb.example/");
    let mut r: HashMap<String, String> = HashMap::new();
    r.insert("title".into(), "Reacher.S01.COMPLETE.1080p".into());
    r.insert("infohash".into(), "ABC123DEF456".into());
    r.insert("details".into(), "/torrent/123".into());
    let rel = to_release(&def, &cfg, &r);
    assert!(rel.magnet.is_some());
    assert!(rel
        .magnet
        .as_deref()
        .unwrap()
        .starts_with("magnet:?xt=urn:btih:ABC123DEF456"));
    assert!(rel.magnet.as_deref().unwrap().contains("dn="));
    assert_eq!(rel.link, None);
}

#[test]
fn to_release_does_not_synthesize_magnet_for_private() {
    let mut def = cat_def();
    def.kind = "private".into();
    let cfg = cfg("https://private.example/");
    let mut r: HashMap<String, String> = HashMap::new();
    r.insert("title".into(), "Some.Release".into());
    r.insert("infohash".into(), "ABC123".into());
    let rel = to_release(&def, &cfg, &r);
    assert_eq!(rel.magnet, None);
    assert_eq!(rel.link, None);
}
