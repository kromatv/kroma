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

const RULES: [(&str, Rename); 8] = [
    ("lowercase", Rename::Lower),
    ("UPPERCASE", Rename::Upper),
    ("PascalCase", Rename::Pascal),
    ("camelCase", Rename::Camel),
    ("snake_case", Rename::Snake),
    ("SCREAMING_SNAKE_CASE", Rename::ScreamingSnake),
    ("kebab-case", Rename::Kebab),
    ("SCREAMING-KEBAB-CASE", Rename::ScreamingKebab),
];

impl Rename {
    pub(super) fn parse(rule: &str) -> Option<Self> {
        RULES
            .iter()
            .find(|(name, _)| *name == rule)
            .map(|(_, rename)| *rename)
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
    fn every_rule_serde_knows_is_read() {
        let read: Vec<Option<Rename>> = RULES.iter().map(|(name, _)| Rename::parse(name)).collect();

        assert_eq!(
            read,
            RULES
                .iter()
                .map(|(_, rule)| Some(*rule))
                .collect::<Vec<_>>()
        );
    }

    #[test]
    fn every_rule_renames_a_field_and_a_variant_as_serde_does() {
        let expected = [
            ("item_id", "inprogress"),
            ("ITEM_ID", "INPROGRESS"),
            ("ItemId", "InProgress"),
            ("itemId", "inProgress"),
            ("item_id", "in_progress"),
            ("ITEM_ID", "IN_PROGRESS"),
            ("item-id", "in-progress"),
            ("ITEM-ID", "IN-PROGRESS"),
        ];

        let renamed: Vec<(String, String)> = RULES
            .iter()
            .map(|(_, rule)| (rule.field("item_id"), rule.variant("InProgress")))
            .collect();

        assert_eq!(
            renamed,
            expected.map(|(f, v)| (f.to_string(), v.to_string()))
        );
    }

    #[test]
    fn an_empty_word_stays_empty_in_pascal_case() {
        let renamed = Rename::Pascal.field("item__id");

        assert_eq!(renamed, "ItemId");
    }

    #[test]
    fn a_rule_serde_does_not_know_is_not_read() {
        let rule = Rename::parse("Title Case");

        assert_eq!(rule, None);
    }
}
