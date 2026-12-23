use crate::db::pipeline::RawItem;

pub(super) fn element_title(item: &RawItem) -> String {
    if item.kind != "episode" {
        return item.title.clone();
    }
    let place = place_in_show(item).unwrap_or_else(|| item.title.clone());
    match item.episode_title.as_deref() {
        Some(name) if !name.is_empty() => format!("{place} « {name} »"),
        _ => place,
    }
}

fn place_in_show(episode: &RawItem) -> Option<String> {
    let show = episode.show_title.clone().filter(|show| !show.is_empty());
    let numbers = episode.season.zip(episode.episode);
    let code = numbers.map(|(season, episode)| format!("S{season:02}E{episode:02}"));
    match (show, code) {
        (Some(show), Some(code)) => Some(format!("{show} - {code}")),
        (show, code) => show.or(code),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn raw_item(kind: &str) -> RawItem {
        RawItem {
            id: "id1".into(),
            kind: kind.into(),
            title: "Some Title".into(),
            year: Some(2020),
            duration_ms: Some(6_000_000),
            show_id: None,
            show_title: None,
            season: None,
            episode: None,
            episode_title: None,
            has_meta: false,
            poster: None,
            genre: None,
        }
    }

    #[test]
    fn element_title_movie_is_plain_title() {
        assert_eq!(element_title(&raw_item("film")), "Some Title");
    }

    #[test]
    fn element_title_episode_composes_show_code_and_name() {
        let mut ep = raw_item("episode");
        ep.show_title = Some("Breaking Bad".into());
        ep.season = Some(2);
        ep.episode = Some(5);
        ep.episode_title = Some("Breakage".into());
        assert_eq!(element_title(&ep), "Breaking Bad - S02E05 « Breakage »");

        ep.episode_title = None;
        assert_eq!(element_title(&ep), "Breaking Bad - S02E05");

        ep.season = None;
        ep.episode = None;
        assert_eq!(element_title(&ep), "Breaking Bad");

        ep.show_title = None;
        assert_eq!(element_title(&ep), "Some Title");
    }

    #[test]
    fn an_episode_outside_any_show_is_named_by_its_number_and_an_empty_name_is_left_out() {
        let mut ep = raw_item("episode");
        ep.show_title = Some(String::new());
        ep.season = Some(1);
        ep.episode = Some(12);
        ep.episode_title = Some(String::new());

        assert_eq!(element_title(&ep), "S01E12");
    }
}
