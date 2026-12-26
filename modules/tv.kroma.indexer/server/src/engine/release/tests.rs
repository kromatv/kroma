use super::super::test_support::{cfg, search_def};
use super::*;

fn released(kind: &str, fields: &[(&str, &str)]) -> Release {
    let def = Definition {
        kind: kind.into(),
        ..search_def("  rows: {selector: tr}")
    };
    let owned = |(name, value): &(&str, &str)| (name.to_string(), value.to_string());
    let fields = fields.iter().map(owned).collect();
    to_release(&def, &cfg("https://site.to/"), &fields)
}

#[test]
fn int_parsing_strips_non_digits() {
    assert_eq!(parse_int("1,234"), Some(1234));
    assert_eq!(parse_int("12 seeders"), Some(12));
    assert_eq!(parse_int("none"), None);
    assert_eq!(parse_int(""), None);
}

#[test]
fn to_release_maps_every_field() {
    let rel = released(
        "semi-private",
        &[
            ("title", "Cool.Movie.2020.1080p"),
            ("details", "/torrent/42"),
            ("download", "/dl/42.torrent"),
            ("size", "1.5 GB"),
            ("seeders", "1,024"),
            ("leechers", "12"),
            ("grabs", "5"),
            ("category", "100"),
            ("imdbid", "0133093"),
            ("tmdbid", "603"),
            ("date", "2020-01-02"),
            ("infohash", "DEADBEEF"),
            ("downloadvolumefactor", "0.5"),
            ("uploadvolumefactor", "1"),
        ],
    );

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
    assert_eq!(
        rel.published_at.as_deref(),
        Some("2020-01-02T00:00:00+00:00")
    );
    assert_eq!(rel.info_hash.as_deref(), Some("DEADBEEF"));
    assert_eq!(rel.download_volume_factor, Some(0.5));
    assert_eq!(rel.upload_volume_factor, Some(1.0));
    assert_eq!(rel.guid, "https://site.to/torrent/42");
}

#[test]
fn a_magnet_in_the_download_field_is_the_magnet_and_the_title_stands_in_for_the_guid() {
    let rel = released(
        "semi-private",
        &[
            ("title", "Only Title"),
            ("download", "magnet:?xt=urn:btih:ABC"),
        ],
    );

    assert_eq!(rel.magnet.as_deref(), Some("magnet:?xt=urn:btih:ABC"));
    assert_eq!(rel.link, None);
    assert_eq!(rel.guid, "Only Title");
    assert!(rel.categories.is_empty());
}

#[test]
fn the_magnet_and_the_guid_a_row_names_come_first() {
    let rel = released(
        "semi-private",
        &[
            ("title", "T"),
            ("guid", "the-guid"),
            ("magnet", "magnet:?xt=urn:btih:KEEP"),
            ("download", "magnet:?xt=urn:btih:OTHER"),
            ("imdbid", "tt42"),
        ],
    );

    assert_eq!(rel.guid, "the-guid");
    assert_eq!(rel.magnet.as_deref(), Some("magnet:?xt=urn:btih:KEEP"));
    assert_eq!(rel.imdb_id.as_deref(), Some("tt42"));
}

#[test]
fn to_release_download_absolute_url_kept() {
    let url = "https://cdn.example/x.torrent";

    let rel = released("semi-private", &[("title", "T"), ("download", url)]);

    assert_eq!(rel.link.as_deref(), Some(url));
}

#[test]
fn only_a_public_site_has_a_magnet_made_from_the_hash() {
    let fields = [
        ("title", "Reacher.S01.COMPLETE.1080p"),
        ("infohash", "ABC123DEF456"),
        ("details", "/torrent/123"),
    ];

    let (public, private) = (released("public", &fields), released("private", &fields));

    let magnet = public.magnet.unwrap();
    assert!(magnet.starts_with("magnet:?xt=urn:btih:ABC123DEF456"));
    assert!(magnet.contains("dn="));
    assert_eq!((public.link, private.link), (None, None));
    assert_eq!(private.magnet, None);
}
