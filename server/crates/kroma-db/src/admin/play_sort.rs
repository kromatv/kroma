//! How the watch log may be ordered.

use super::time_watched::TIME_WATCHED;

/// A column the watch log may be ordered by. Nothing outside this enum reaches
/// the `ORDER BY`, so an unknown column name is refused rather than bound.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum PlayColumn {
    Username,
    Kind,
    Title,
    Player,
    Device,
    #[default]
    EndedAt,
    WatchedMs,
}

const TITLE: &[&str] = &["COALESCE(h.show_title,h.title)", "h.season", "h.episode"];
const COLUMNS: [(PlayColumn, &str, &[&str]); 7] = [
    (PlayColumn::Username, "username", &["h.username"]),
    (PlayColumn::Kind, "kind", &["h.kind"]),
    (PlayColumn::Title, "title", TITLE),
    (PlayColumn::Player, "player", &["h.player"]),
    (PlayColumn::Device, "device", &["h.device"]),
    (PlayColumn::EndedAt, "endedAt", &["h.ended_at"]),
    (PlayColumn::WatchedMs, "watchedMs", &[TIME_WATCHED]),
];

impl PlayColumn {
    pub fn parse(name: &str) -> Option<PlayColumn> {
        let mut columns = COLUMNS.iter();
        Some(columns.find(|(_, known, _)| *known == name)?.0)
    }

    fn sql(self) -> impl Iterator<Item = &'static str> {
        let ordered = COLUMNS.iter().filter(move |(column, ..)| *column == self);
        ordered.flat_map(|(.., sql)| sql.iter().copied())
    }
}

/// The default is the newest session first.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PlaySort {
    pub column: PlayColumn,
    pub descending: bool,
}

impl Default for PlaySort {
    fn default() -> Self {
        PlaySort {
            column: PlayColumn::default(),
            descending: true,
        }
    }
}

impl PlaySort {
    /// Parse `<column>:<asc|desc>`; `None` for an unknown column or direction.
    pub fn parse(value: &str) -> Option<PlaySort> {
        let (name, dir) = value.split_once(':').unwrap_or((value, "desc"));
        let descending = match dir {
            "desc" => true,
            "asc" => false,
            _ => return None,
        };
        Some(PlaySort {
            column: PlayColumn::parse(name)?,
            descending,
        })
    }

    pub(super) fn clause(self) -> String {
        let dir = if self.descending { "DESC" } else { "ASC" };
        let mut parts: Vec<String> = self
            .column
            .sql()
            .map(|col| format!("{col} {dir}"))
            .collect();
        parts.push("h.id ASC".into());
        parts.join(", ")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_column_the_table_has_can_order_it() {
        assert_eq!(
            PlaySort::parse("username:asc"),
            Some(PlaySort {
                column: PlayColumn::Username,
                descending: false
            })
        );
        assert_eq!(
            PlaySort::parse("endedAt"),
            Some(PlaySort {
                column: PlayColumn::EndedAt,
                descending: true
            })
        );
        assert_eq!(PlaySort::parse("title:sideways"), None);
        assert_eq!(PlaySort::parse("ended_at:asc"), None);
        assert_eq!(PlaySort::parse("h.title; DROP TABLE users:asc"), None);
        assert_eq!(PlaySort::default().column, PlayColumn::EndedAt);
    }
}
