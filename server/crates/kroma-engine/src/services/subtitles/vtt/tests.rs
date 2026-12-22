use super::*;

#[test]
fn an_srt_gets_a_header_and_dots_in_its_times_alone() {
    let srt = "\u{feff}1\n00:00:01,000 --> 00:00:04,000\nOne, two\nThree\n";

    let vtt = to_vtt(srt);

    assert_eq!(
        vtt,
        "WEBVTT\n\n1\n00:00:01.000 --> 00:00:04.000\nOne, two\nThree\n"
    );
}

#[test]
fn a_webvtt_passes_through_without_its_byte_order_mark() {
    let body = "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHi, you\n";

    assert_eq!(to_vtt(body), body);
    assert_eq!(to_vtt(&format!("\u{feff}{body}")), body);
}
