#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Rename {
    Lower,
    Upper,
    Pascal,
    Camel,
    Snake,
    ScreamingSnake,
    Kebab,
    ScreamingKebab,
}

impl Rename {
    pub(super) fn parse(rule: &str) -> Option<Self> {
        Some(match rule {
            "lowercase" => Self::Lower,
            "UPPERCASE" => Self::Upper,
            "PascalCase" => Self::Pascal,
            "camelCase" => Self::Camel,
            "snake_case" => Self::Snake,
            "SCREAMING_SNAKE_CASE" => Self::ScreamingSnake,
            "kebab-case" => Self::Kebab,
            "SCREAMING-KEBAB-CASE" => Self::ScreamingKebab,
            _ => return None,
        })
    }

    pub(super) fn field(self, field: &str) -> String {
        let pascal: String = field.split('_').map(capitalized).collect();
        match self {
            Self::Lower | Self::Snake => field.to_string(),
            Self::Upper | Self::ScreamingSnake => field.to_ascii_uppercase(),
            Self::Pascal => pascal,
            Self::Camel => uncapitalized(&pascal),
            Self::Kebab => field.replace('_', "-"),
            Self::ScreamingKebab => field.replace('_', "-").to_ascii_uppercase(),
        }
    }

    pub(super) fn variant(self, variant: &str) -> String {
        match self {
            Self::Lower => variant.to_ascii_lowercase(),
            Self::Upper => variant.to_ascii_uppercase(),
            Self::Pascal => variant.to_string(),
            Self::Camel => uncapitalized(variant),
            Self::Snake | Self::ScreamingSnake | Self::Kebab | Self::ScreamingKebab => {
                self.field(&snake(variant))
            }
        }
    }
}

fn snake(pascal: &str) -> String {
    let mut out = String::new();
    for (index, c) in pascal.char_indices() {
        if c.is_ascii_uppercase() && index > 0 {
            out.push('_');
        }
        out.push(c.to_ascii_lowercase());
    }
    out
}

fn capitalized(word: &str) -> String {
    let mut chars = word.chars();
    chars
        .next()
        .map(|first| first.to_ascii_uppercase().to_string() + chars.as_str())
        .unwrap_or_default()
}

fn uncapitalized(word: &str) -> String {
    let mut chars = word.chars();
    chars
        .next()
        .map(|first| first.to_ascii_lowercase().to_string() + chars.as_str())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_field_reads_in_camel_case_as_serde_writes_it() {
        let renamed = Rename::Camel.field("software_version");

        assert_eq!(renamed, "softwareVersion");
    }

    #[test]
    fn a_variant_reads_in_camel_case_as_serde_writes_it() {
        let renamed = Rename::Camel.variant("InProgress");

        assert_eq!(renamed, "inProgress");
    }

    #[test]
    fn a_variant_reads_in_kebab_case_as_serde_writes_it() {
        let renamed = Rename::Kebab.variant("InProgress");

        assert_eq!(renamed, "in-progress");
    }

    #[test]
    fn a_variant_reads_in_lowercase_without_separators() {
        let renamed = Rename::Lower.variant("InProgress");

        assert_eq!(renamed, "inprogress");
    }

    #[test]
    fn a_rule_serde_does_not_know_is_not_read() {
        let rule = Rename::parse("Title Case");

        assert_eq!(rule, None);
    }
}
