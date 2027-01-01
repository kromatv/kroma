use super::ledgers::{Ledgers, Recorded};
use super::status::resolve_status;
use crate::db::pipeline::{RawItem, RawShow};
use crate::model::Treatment;

fn treatment(key: &str, recorded: Option<&Recorded>, done: bool) -> Treatment {
    let status = resolve_status(recorded.map(|(status, _)| status.as_str()), done, false);
    let error = recorded
        .filter(|_| status == "failed")
        .and_then(|(_, error)| error.clone());
    Treatment {
        key: key.to_string(),
        status: status.to_string(),
        error,
    }
}

pub(super) fn of_film(film: &RawItem, ledgers: &Ledgers) -> Vec<Treatment> {
    let id = &film.id;
    let stages = [
        treatment("probe", None, ledgers.probed.contains(id)),
        treatment("metadata", ledgers.metadata.get(id), film.has_meta),
        treatment("storyboard", ledgers.storyboard.get(id), true),
        treatment("subtitles", ledgers.subtitles.get(id), true),
        treatment("credits", ledgers.credits.get(id), true),
        embedding(id, ledgers),
    ];
    stages.into_iter().chain(asked_for(id, ledgers)).collect()
}

pub(super) fn of_episode(episode: &RawItem, ledgers: &Ledgers) -> Vec<Treatment> {
    let id = &episode.id;
    let season = episode.show_id.as_deref().zip(episode.season);
    let markers = season.and_then(|(show, number)| ledgers.season_markers(show, number));
    let stages = [
        treatment("probe", None, ledgers.probed.contains(id)),
        treatment("storyboard", ledgers.storyboard.get(id), true),
        treatment("subtitles", ledgers.subtitles.get(id), true),
        treatment("markers", markers, true),
    ];
    stages.into_iter().chain(asked_for(id, ledgers)).collect()
}

pub(super) fn of_show(show: &RawShow, ledgers: &Ledgers) -> Vec<Treatment> {
    vec![
        treatment("metadata", ledgers.metadata.get(&show.id), show.has_meta),
        embedding(&show.id, ledgers),
    ]
}

// What only some titles go through is listed for those alone.
fn asked_for(id: &str, ledgers: &Ledgers) -> Vec<Treatment> {
    let optional = [("preview", &ledgers.preview), ("songs", &ledgers.songs), ("faces", &ledgers.faces)];
    optional
        .into_iter()
        .filter_map(|(stage, ledger)| Some(treatment(stage, Some(ledger.get(id)?), true)))
        .collect()
}

fn embedding(id: &str, ledgers: &Ledgers) -> Treatment {
    treatment(
        "embed",
        ledgers.embed.get(id),
        ledgers.embedded.contains(id),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn recorded(status: &str, error: &str) -> Recorded {
        (status.to_string(), Some(error.to_string()))
    }

    #[test]
    fn only_a_failure_carries_its_error() {
        let failed = treatment("embed", Some(&recorded("failed", "boom")), true);
        let running = treatment("embed", Some(&recorded("running", "stale")), true);

        assert_eq!(
            (failed.key.as_str(), failed.status.as_str()),
            ("embed", "failed")
        );
        assert_eq!(failed.error.as_deref(), Some("boom"));
        assert_eq!((running.status.as_str(), running.error), ("running", None));
    }

    #[test]
    fn a_stage_with_no_record_is_what_its_artifact_says() {
        assert_eq!(treatment("probe", None, true).status, "done");
        assert_eq!(treatment("probe", None, false).status, "pending");
    }
}
