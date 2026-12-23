use std::path::PathBuf;

use serde::{Deserialize, Serialize};

/// One folder under its two names: `remote` as a download client reports it,
/// `local` as this server opens it. Both empty when the two agree, as they do
/// for a client on the same machine.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct FolderMapping {
    pub remote: String,
    pub local: String,
}

impl FolderMapping {
    /// The same folder with the spaces around each name dropped, or `None` when
    /// only one of the two is given.
    pub fn checked(&self) -> Option<Self> {
        let [remote, local] = [&self.remote, &self.local].map(|name| name.trim().to_string());
        (remote.is_empty() == local.is_empty()).then_some(Self { remote, local })
    }

    /// Where `reported`, a path the client gave, is on this server: unchanged
    /// when it is not under the mapped folder.
    pub fn here(&self, reported: &str) -> String {
        self.below(reported)
            .unwrap_or_else(|| reported.to_string())
    }

    fn below(&self, reported: &str) -> Option<String> {
        if self.remote.is_empty() {
            return None;
        }
        let names = names_in(reported);
        let below = names.strip_prefix(names_in(&self.remote).as_slice())?;
        let local: PathBuf = std::iter::once(self.local.as_str())
            .chain(below.iter().copied())
            .collect();
        Some(local.to_string_lossy().into_owned())
    }
}

fn names_in(path: &str) -> Vec<&str> {
    let separators: &[char] = if path.starts_with('/') {
        &['/']
    } else {
        &['/', '\\']
    };
    path.split(separators)
        .filter(|name| !name.is_empty())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mapping(remote: &str, local: &str) -> FolderMapping {
        FolderMapping {
            remote: remote.into(),
            local: local.into(),
        }
    }

    #[test]
    fn a_folder_under_the_mapped_one_is_found_under_its_local_name() {
        let mapping = mapping("/data/downloads", "/media/downloads");

        let here = mapping.here("/data/downloads/tv/Dark.S01E01");

        assert_eq!(here, "/media/downloads/tv/Dark.S01E01");
    }

    #[test]
    fn a_slash_at_the_end_of_either_name_changes_nothing() {
        let mapping = mapping("/data/downloads/", "/media/downloads/");

        let here = mapping.here("/data/downloads/Dark");

        assert_eq!(here, "/media/downloads/Dark");
    }

    #[test]
    fn the_mapped_folder_itself_is_found_too() {
        let mapping = mapping("/data/downloads", "/media/downloads");

        let here = mapping.here("/data/downloads/");

        assert_eq!(here, "/media/downloads");
    }

    #[test]
    fn a_folder_that_only_starts_with_the_same_letters_is_left_alone() {
        let mapping = mapping("/data/downloads", "/media/downloads");

        let here = mapping.here("/data/downloads-old/Dark");

        assert_eq!(here, "/data/downloads-old/Dark");
    }

    #[test]
    fn a_client_on_windows_is_followed_whichever_slash_it_writes() {
        let mapping = mapping(r"D:\Downloads", "/media/downloads");

        let here = [r"D:\Downloads\tv\Dark", "D:/Downloads/tv/Dark"].map(|path| mapping.here(path));

        assert_eq!(here, ["/media/downloads/tv/Dark", "/media/downloads/tv/Dark"]);
    }

    #[test]
    fn a_backslash_in_a_name_is_part_of_it_on_a_client_that_is_not_windows() {
        let mapping = mapping("/downloads", "/media");

        let here = mapping.here(r"/downloads/AC\DC");

        assert_eq!(here, r"/media/AC\DC");
    }

    #[test]
    fn everything_a_client_holds_can_be_mapped_from_its_root() {
        let mapping = mapping("/", "/mnt/seedbox");

        let here = mapping.here("/downloads/Dark");

        assert_eq!(here, "/mnt/seedbox/downloads/Dark");
    }

    #[test]
    fn no_mapping_leaves_every_path_alone() {
        let here = FolderMapping::default().here("/data/downloads/Dark");

        assert_eq!(here, "/data/downloads/Dark");
    }

    #[test]
    fn a_folder_named_on_one_side_only_is_no_mapping() {
        let checked = [
            mapping("/data", " ").checked(),
            mapping("", "/media").checked(),
            mapping(" ", "").checked(),
            mapping(" /data ", " /media ").checked(),
        ];

        assert_eq!(
            checked,
            [
                None,
                None,
                Some(FolderMapping::default()),
                Some(mapping("/data", "/media")),
            ]
        );
    }
}
