use crate::i18n::content_locales;

/// `spelled` for every language content is kept in, one after the other.
pub fn in_each_language(spelled: impl Fn(&str) -> String) -> String {
    let each: Vec<String> = content_locales()
        .iter()
        .map(|locale| spelled(locale))
        .collect();
    each.join(", ")
}

/// The JSON object a model writes one text in, a field for each language.
pub fn text_shape() -> String {
    format!(
        "{{{}}}",
        in_each_language(|locale| format!("\"{locale}\":string"))
    )
}
