use super::said;

fn each_is_said(expected: &[(&str, &str)]) {
    for (text, written) in expected {
        assert_eq!(said(text), *written, "{text:?}");
    }
}

#[test]
fn lines_are_said_as_they_are() {
    each_is_said(&[
        ("Hello.\r\nAnd you?", "Hello.\nAnd you?"),
        ("  Hello.  \n  And you?  ", "Hello.\nAnd you?"),
        ("Déjà vu 日本", "Déjà vu 日本"),
        ("one\\Ntwo\\hthree\\q", "one\ntwo\u{a0}three\\q"),
    ]);
}

#[test]
fn an_empty_line_never_ends_a_subtitle_early() {
    each_is_said(&[("one\n\n\ntwo\n\n", "one\ntwo"), ("\n\none", "one")]);
}

#[test]
fn what_says_nothing_is_empty() {
    each_is_said(&[("", ""), (" \r\n ", ""), ("<i></i>", ""), ("{\\an8}", "")]);
}

#[test]
fn bold_italic_and_underlined_text_stays_so() {
    each_is_said(&[
        ("<i>one</i> two", "<i>one</i> two"),
        ("<B>one</B>", "<b>one</b>"),
        ("<b><i>one</b> two</i>", "<b><i>one</i></b><i> two</i>"),
        ("<u>never closed", "<u>never closed</u>"),
        ("never opened</i>", "never opened"),
    ]);
}

#[test]
fn a_tag_that_means_nothing_here_is_not_shown() {
    each_is_said(&[
        ("<font color=\"red\">one</font>", "one"),
        ("one<br>two<br/>three", "one\ntwo\nthree"),
        ("<c.yellow>one", "<c.yellow>one"),
    ]);
}

#[test]
fn what_only_looks_like_a_tag_is_shown() {
    let long = format!("<{}>", "a".repeat(300));
    each_is_said(&[
        ("1 < 2 > 0", "1 < 2 > 0"),
        ("I <3 you", "I <3 you"),
        ("<<A title>>", "<<A title>>"),
        ("<unended", "<unended"),
        (&long, &long),
    ]);
}

#[test]
fn orders_kept_from_another_format_are_not_shown() {
    each_is_said(&[
        ("{\\an8}up here", "up here"),
        ("{y:i}one", "one"),
        ("{one}", "{one}"),
        ("{never closed", "{never closed"),
    ]);
}
