use super::Line;

#[test]
fn an_order_is_followed_and_what_comes_after_it_is_given() {
    let mut line = Line::default();
    line.character('a');

    let left = [
        line.escape("\\Nb"),
        line.escape("\\hb"),
        line.escape("\\xb"),
        line.escape("b"),
    ];

    assert_eq!(left, [Some("b"), Some("b"), None, None]);
    assert_eq!(line.into_text(), "a");
}

#[test]
fn a_style_closed_under_another_leaves_the_other_open() {
    let mut line = Line::default();

    for (tag, is_open) in [('b', true), ('i', true), ('b', false), ('x', true)] {
        line.style(tag, is_open);
    }
    line.character('a');

    assert_eq!(line.into_text(), "<b><i></i></b><i>a</i>");
}

#[test]
fn a_line_knows_where_it_is() {
    let mut line = Line::default();
    let at_first = line.is_at_a_start();

    line.character('a');
    let within = (line.is_at_a_start(), line.ends_with('a'));
    line.end();

    assert!(at_first);
    assert_eq!(within, (false, true));
    assert!(line.is_at_a_start());
}
