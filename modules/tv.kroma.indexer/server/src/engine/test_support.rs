use crate::definition::Definition;
use crate::IndexerConfig;

pub(super) fn build_def(yaml: &str) -> Definition {
    crate::definition::parse(yaml.as_bytes()).expect("definition fixture must parse")
}

pub(super) fn cfg(base: &str) -> IndexerConfig {
    IndexerConfig {
        base_url: base.to_string(),
        settings: std::collections::HashMap::new(),
    }
}

/// A definition that searches with `search`, the lines under its `search:`.
pub(super) fn search_def(search: &str) -> Definition {
    build_def(&format!(
        r#"
id: t
name: T
caps:
  categorymappings:
    - {{id: 100, cat: Movies/HD}}
    - {{id: 200, cat: TV/HD}}
    - {{id: 2000, cat: Movies}}
search:
{search}
"#
    ))
}

/// A definition that reads each of `rows` with `fields`, one to a line.
pub(super) fn rows_def(rows: &str, fields: &str) -> Definition {
    search_def(&format!("  rows: {rows}\n  fields:\n{fields}"))
}
