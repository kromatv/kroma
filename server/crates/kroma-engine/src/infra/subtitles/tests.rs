use super::{cache_path, converted};

#[test]
fn a_subtitle_file_is_converted_once_and_read_back_after_that() {
    let dir = kroma_testing::temp_dir("subs-converted-once");
    let file = dir.path().join("Film.fr.srt");
    std::fs::write(&file, "1\n00:00:01,000 --> 00:00:02,000\nBonjour\n").expect("a subtitle");
    let first = converted(dir.path(), &file).expect("a conversion");
    std::fs::write(&first, "WEBVTT\n\nkept\n").expect("mark the conversion");

    let again = converted(dir.path(), &file).expect("the same conversion");

    assert_eq!(again, first);
    assert_eq!(first, cache_path(dir.path(), &file.to_string_lossy(), 0));
    assert_eq!(
        std::fs::read_to_string(again).expect("the conversion"),
        "WEBVTT\n\nkept\n"
    );
}

#[test]
fn a_subtitle_file_that_is_gone_converts_to_nothing() {
    let dir = kroma_testing::temp_dir("subs-converted-gone");

    assert_eq!(converted(dir.path(), &dir.path().join("Film.fr.srt")), None);
}
