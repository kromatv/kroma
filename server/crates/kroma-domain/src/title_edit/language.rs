const TAG_MAX: usize = 35;

pub(super) fn is_tag(text: &str) -> bool {
    let mut subtags = text.split('-');
    let primary = subtags.next().unwrap_or_default();
    text.len() <= TAG_MAX && is_primary(primary) && subtags.all(is_subtag)
}

fn is_primary(subtag: &str) -> bool {
    (2..=3).contains(&subtag.len()) && subtag.as_bytes().iter().all(u8::is_ascii_alphabetic)
}

fn is_subtag(subtag: &str) -> bool {
    (1..=8).contains(&subtag.len()) && subtag.as_bytes().iter().all(u8::is_ascii_alphanumeric)
}
