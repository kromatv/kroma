use super::said;
use crate::text::styles::Styles;

const STYLES: &str = "[V4+ Styles]
Format: Name, Bold, Italic
Style: Plain,0,0
Style: Slanted,0,-1";

fn each_is_said(style: &str, expected: &[(&str, &str)]) {
    let styles = Styles::read(STYLES);
    for (text, written) in expected {
        let line = format!("0,0,{style},Someone,0,0,0,,{text}");
        assert_eq!(said(&line, &styles), *written, "{text:?}");
    }
}

#[test]
fn only_the_words_of_a_line_are_said() {
    each_is_said(
        "Plain",
        &[
            ("Hello, you, there", "Hello, you, there"),
            ("one\\Ntwo\\nthree\\hfour", "one\ntwo\nthree\u{a0}four"),
            ("{\\pos(10,20)\\fad(1,2)}one{a note} two", "one two"),
            ("{never closed", "{never closed"),
            ("one\r\n", "one"),
        ],
    );
}

#[test]
fn a_drawing_is_not_text() {
    each_is_said(
        "Plain",
        &[("{\\p1}m 0 0 l 9 9{\\p0}one", "one"), ("{\\p1}m 0 0", "")],
    );
}

#[test]
fn bold_is_told_by_a_yes_or_by_a_weight() {
    each_is_said(
        "Plain",
        &[
            ("{\\b1}one{\\b0} two", "<b>one</b> two"),
            ("{\\b700}one", "<b>one</b>"),
            ("{\\b400}one", "one"),
            ("{\\i1\\u1}one", "<i><u>one</u></i>"),
        ],
    );
}

#[test]
fn text_goes_back_to_its_style_where_it_is_told_to() {
    each_is_said(
        "Slanted",
        &[
            ("one", "<i>one</i>"),
            ("{\\i0}one{\\i} two", "<i></i>one<i> two</i>"),
            ("{\\i0}one{\\r} two", "<i></i>one<i> two</i>"),
            ("one{\\rPlain} two", "<i>one</i> two"),
            ("one{\\rnd3} two{\\c&HFF&}", "<i>one two</i>"),
        ],
    );
}

#[test]
fn a_line_that_lacks_a_field_says_nothing() {
    assert_eq!(said("0,0,Plain,Someone,0,0,0", &Styles::default()), "");
}
