use std::env;
use std::path::PathBuf;
use std::str::FromStr;

/// What a variable says, without the spaces around it. `None` when it is unset
/// or blank.
pub(crate) fn text(name: &str) -> Option<String> {
    let raw = env::var(name).ok()?;
    Some(raw.trim().to_string()).filter(|text| !text.is_empty())
}

/// The same, where an unset variable means `default` and a blank one nothing.
pub(crate) fn text_or(name: &str, default: &str) -> Option<String> {
    match env::var_os(name) {
        Some(_) => text(name),
        None => Some(default.into()),
    }
}

pub(crate) fn number<N: FromStr>(name: &str) -> Option<N> {
    text(name)?.parse().ok()
}

/// Off in one of the words for it or when blank, on otherwise, and `None` when
/// the variable is unset.
pub(crate) fn switch(name: &str) -> Option<bool> {
    env::var_os(name)?;
    Some(text(name).is_some_and(|word| !is_off(&word)))
}

/// On unless the variable holds one of the words for off.
pub(crate) fn unless_off(name: &str) -> bool {
    text(name).is_none_or(|word| !is_off(&word))
}

fn is_off(word: &str) -> bool {
    matches!(word, "0" | "false" | "no" | "off")
}

pub(crate) fn base_url(name: &str) -> Option<String> {
    let url = text(name)?.trim_end_matches('/').to_string();
    Some(url).filter(|url| !url.is_empty())
}

/// The names in a list separated by commas, semicolons or spaces.
pub(crate) fn list(name: &str) -> Vec<String> {
    parts(name, &[',', ' ', ';'])
}

pub(crate) fn origins(name: &str) -> Vec<String> {
    list(name)
        .iter()
        .map(|origin| origin.trim_end_matches('/').to_string())
        .collect()
}

pub(crate) fn folder(name: &str) -> Option<PathBuf> {
    text(name).map(PathBuf::from)
}

/// The folders in a list. `;` and `,` separate them on top of the `:` of Unix,
/// since the examples of NAS install wizards commonly use a semicolon.
pub(crate) fn folders(name: &str) -> Vec<PathBuf> {
    let separators: &[char] = if cfg!(windows) {
        &[';', ',']
    } else {
        &[':', ';', ',']
    };
    parts(name, separators)
        .into_iter()
        .map(PathBuf::from)
        .collect()
}

fn parts(name: &str, separators: &[char]) -> Vec<String> {
    text(name)
        .unwrap_or_default()
        .split(separators)
        .map(str::trim)
        .filter(|part| !part.is_empty())
        .map(str::to_string)
        .collect()
}
