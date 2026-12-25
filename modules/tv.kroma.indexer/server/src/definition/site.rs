use super::Definition;

impl Definition {
    /// The address to reach the tracker at, given the one its indexer was saved
    /// with: the definition's first link once that one is listed as an old
    /// address. It always ends with a slash, which templates count on when they
    /// write `{{ .Config.sitelink }}browse.php`.
    pub fn site(&self, saved: &str) -> String {
        let moved = names(&self.legacylinks, saved) && !names(&self.links, saved);
        let site = match self.links.first() {
            Some(current) if moved => current,
            _ => saved,
        };
        format!("{}/", bare(site))
    }
}

fn names(links: &[String], saved: &str) -> bool {
    links
        .iter()
        .any(|link| bare(link).eq_ignore_ascii_case(bare(saved)))
}

fn bare(link: &str) -> &str {
    link.trim().trim_end_matches('/')
}

#[cfg(test)]
mod tests {
    use crate::definition::{parse, Definition};

    fn tracker(links: &str, legacylinks: &str) -> Definition {
        let yaml = format!(
            "\
id: demo
name: Demo
links: [{links}]
legacylinks: [{legacylinks}]
caps: {{}}
search:
  rows: {{}}
"
        );
        parse(yaml.as_bytes()).unwrap()
    }

    #[test]
    fn a_tracker_that_moved_is_reached_at_its_first_link() {
        let moved = tracker(
            "https://new.example/, https://mirror.example/",
            "https://old.example/, https://older.example/",
        );

        assert_eq!(moved.site("https://old.example/"), "https://new.example/");
        assert_eq!(moved.site("https://Older.example"), "https://new.example/");
    }

    #[test]
    fn a_mirror_or_an_address_the_owner_typed_is_kept() {
        let tracker = tracker(
            "https://new.example/, https://mirror.example/",
            "https://old.example/",
        );

        assert_eq!(
            tracker.site("https://mirror.example/"),
            "https://mirror.example/"
        );
        assert_eq!(
            tracker.site("http://127.0.0.1:9117/"),
            "http://127.0.0.1:9117/"
        );
    }

    #[test]
    fn an_address_listed_as_current_and_as_old_is_kept() {
        let tracker = tracker(
            "https://new.example/, https://both.example/",
            "https://both.example/",
        );

        assert_eq!(
            tracker.site("https://both.example/"),
            "https://both.example/"
        );
    }

    #[test]
    fn an_old_address_is_kept_when_the_definition_has_no_current_one() {
        let closed = tracker("", "https://old.example/");

        assert_eq!(closed.site("https://old.example/"), "https://old.example/");
    }

    #[test]
    fn an_address_saved_without_its_last_slash_gets_one() {
        let tracker = tracker("https://new.example/", "");

        assert_eq!(
            tracker.site(" https://new.example "),
            "https://new.example/"
        );
    }
}
