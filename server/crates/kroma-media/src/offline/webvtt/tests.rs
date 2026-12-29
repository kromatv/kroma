use super::*;

const ITALIC: Style = Style { bold: false, italic: true, underlined: false };
const BOLD: Style = Style { bold: true, italic: false, underlined: false };

fn said(text: &str) -> (String, Vec<(Range<u16>, Style)>) {
    let webvtt = format!("WEBVTT\n\n00:01.000 --> 00:02.000\n{text}\n");
    let line = lines(&webvtt).pop().expect("a line");
    (line.text, line.styles)
}

#[test]
fn each_line_is_read_with_its_times_and_all_it_says() {
    let webvtt = "WEBVTT\n\nNOTE by hand\n\n1\n00:00.200 --> 00:01.500\nBonjour\nà tous\n\n\
        01:02:03.004 --> 01:02:05.000 line:10% align:left\nHello\n";

    let lines = lines(webvtt);

    let read: Vec<_> = lines.iter().map(|line| (line.from, line.to, line.text.as_str())).collect();
    assert_eq!(read, [(200, 1500, "Bonjour\nà tous"), (3_723_004, 3_725_000, "Hello")]);
}

#[test]
fn a_line_that_says_nothing_or_ends_before_it_begins_is_left_out() {
    let webvtt = "WEBVTT\r\n\r\n00:01.000 --> 00:02.000\r\n<i></i>\r\n\r\n\
        00:05.000 --> 00:04.000\r\nBack\r\n\r\n00:0x.000 --> 00:04.000\r\nWhen\r\n\r\n\
        00:06.000 --> 00:07.000\r\nKept\r\n";

    let texts: Vec<String> = lines(webvtt).into_iter().map(|line| line.text).collect();

    assert_eq!(texts, ["Kept"]);
}

#[test]
fn letters_in_italics_are_counted_as_letters_and_not_as_bytes() {
    assert_eq!(said("É<i>té</i>"), ("Été".to_owned(), vec![(1..3, ITALIC)]));
}

#[test]
fn styles_within_each_other_are_told_apart() {
    let both = Style { bold: true, ..ITALIC };

    let (text, styles) = said("<b>a<i>b</i></b>c<b>d");

    assert_eq!(text, "abcd");
    assert_eq!(styles, [(0..1, BOLD), (1..2, both), (3..4, BOLD)]);
}

#[test]
fn a_tag_that_is_no_style_leaves_its_text_as_it_is() {
    let (text, styles) = said("<v Anna>One <c.yellow>two</c> <00:01.500>three</v>");

    assert_eq!(text, "One two three");
    assert!(styles.is_empty());
}

#[test]
fn letters_written_by_their_name_are_read_and_a_lone_mark_is_a_letter() {
    let (text, _) = said("Tom &amp; Ann &lt;3 a &unknown; b & c 1 < 2");

    assert_eq!(text, "Tom & Ann <3 a &unknown; b & c 1 < 2");
}

#[test]
fn an_underlined_word_is_underlined_alone() {
    let underlined = Style { underlined: true, ..Style::default() };

    assert_eq!(said("a <u>b</u> c"), ("a b c".to_owned(), vec![(2..3, underlined)]));
}
