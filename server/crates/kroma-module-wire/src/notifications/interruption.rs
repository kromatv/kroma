//! How loudly a notification may break into what its reader is doing.

use serde::{Deserialize, Serialize};

/// How loudly a notification may break in, in Apple's three steps. `Passive`
/// lands in the list without a sound, `Active` is a banner, and `TimeSensitive`
/// is for what is worth nothing a few minutes later, such as an invitation to
/// watch now: it rings through a phone's focus modes where the reader allows it,
/// and a television shows it over what is playing.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Interruption {
    Passive,
    #[default]
    Active,
    TimeSensitive,
}

crate::spellings! {
    Interruption {
        Passive => "passive",
        Active => "active",
        TimeSensitive => "time_sensitive",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_level_round_trips_through_its_wire_string() {
        for level in [
            Interruption::Passive,
            Interruption::Active,
            Interruption::TimeSensitive,
        ] {
            let json = serde_json::to_string(&level).unwrap();

            assert_eq!(json, format!("\"{}\"", level.as_str()));
            assert_eq!(Interruption::parse(level.as_str()), Some(level));
        }
        assert_eq!(Interruption::default(), Interruption::Active);
    }
}
