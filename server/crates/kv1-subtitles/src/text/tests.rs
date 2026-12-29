use super::Script;

fn said(codec: &str, bytes: &[u8]) -> Option<String> {
    Script::of(codec, b"").map(|script| script.said(bytes))
}

#[test]
fn each_track_of_lines_is_read_as_what_it_is() {
    const LINE: &[u8] = b"0,0,Style,,0,0,0,,{\\i1}one";

    assert_eq!(
        said("S_TEXT/UTF8", b"<b>one").as_deref(),
        Some("<b>one</b>")
    );
    assert_eq!(said("S_TEXT/ASCII", b"one").as_deref(), Some("one"));
    assert_eq!(
        said("S_TEXT/WEBVTT", b" <v Ann>one\n").as_deref(),
        Some("<v Ann>one")
    );
    for codec in ["S_TEXT/ASS", "S_TEXT/SSA", "S_ASS", "S_SSA"] {
        assert_eq!(said(codec, LINE).as_deref(), Some("<i>one</i>"), "{codec}");
    }
}

#[test]
fn a_track_of_pictures_has_no_lines() {
    assert_eq!(said("S_HDMV/PGS", b""), None);
    assert_eq!(said("S_VOBSUB", b""), None);
}

#[test]
fn text_of_an_older_file_and_what_follows_its_end_are_read_right() {
    let accents = said("S_TEXT/UTF8", b"d\xE9j\xE0 vu\0rest");

    assert_eq!(accents.as_deref(), Some("déjà vu"));
}
