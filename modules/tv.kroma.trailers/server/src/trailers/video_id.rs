use anyhow::{bail, Result};

/// A YouTube video id: eleven letters, digits, `-` or `_`, so it is also a
/// safe folder name.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VideoId(String);

impl VideoId {
    pub fn parse(raw: &str) -> Result<Self> {
        let valid = raw.len() == 11
            && raw
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        if !valid {
            bail!("{raw:?} is not a YouTube video id");
        }
        Ok(Self(raw.to_string()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Display for VideoId {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_id_of_eleven_letters_digits_dashes_and_underscores_is_kept_as_it_is() {
        let id = VideoId::parse("qu5-7RAL_pE").unwrap();

        assert_eq!(id.as_str(), "qu5-7RAL_pE");
        assert_eq!(id.to_string(), "qu5-7RAL_pE");
    }

    #[test]
    fn a_video_id_that_could_name_another_folder_is_refused() {
        let ids = [
            "../../etc/pa",
            "../etc/pass",
            "short",
            "qu5n7RALVpE/",
            "qu5n7RALVp.",
        ];

        let refused = ids.iter().all(|raw| VideoId::parse(raw).is_err());

        assert!(refused);
    }
}
