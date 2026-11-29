//! The chapters a media file's container marks, as the player's progress bar
//! draws them.

use serde::{Deserialize, Serialize};

/// One chapter of a media file, bounds in milliseconds. `title` is absent when
/// the file names none.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Chapter {
    pub start_ms: u64,
    pub end_ms: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn leaves_out_a_title_the_file_does_not_name() {
        let chapter = Chapter {
            start_ms: 96_000,
            end_ms: 2_760_000,
            title: None,
        };

        let written = serde_json::to_value(&chapter).unwrap();

        assert_eq!(written, json!({ "startMs": 96_000, "endMs": 2_760_000 }));
    }
}
