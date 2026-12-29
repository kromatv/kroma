use super::Styles;

const SCRIPT: &str = "[Script Info]
Style: Not one,1,1,1

[V4+ Styles]
Format: Name, Fontname, Bold, Italic, Underline
Style: Default,Arial,0,0,0
Style: *Loud,Arial,-1,0,1
Style: Quiet, Arial, 0, 1, 0

[Events]
Style: Late,Arial,1,1,1";

#[test]
fn each_style_says_what_its_text_is() {
    let styles = Styles::read(SCRIPT);

    let told = ["Default", "Loud", "*Loud", "Quiet"].map(|name| styles.of(name).to_vec());

    assert_eq!(told, [vec![], vec!['b', 'u'], vec!['b', 'u'], vec!['i']]);
}

#[test]
fn a_style_outside_its_section_or_without_a_name_is_none() {
    let nameless = Styles::read("[V4 Styles]\nFormat: Bold\nStyle: 1");

    let styles = Styles::read(SCRIPT);

    assert_eq!(nameless.0.len(), 0);
    assert_eq!(styles.0.len(), 3);
    assert!(
        ["Not one", "Late", ""]
            .iter()
            .all(|name| styles.of(name).is_empty())
    );
}
