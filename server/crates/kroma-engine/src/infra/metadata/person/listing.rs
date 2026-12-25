use std::collections::HashMap;

use super::{credit_from, is_appearance, listing_order, CombinedCredits, RawCredit, TmdbCredit};

type Listed<'a> = (&'a RawCredit, &'static str);

pub(super) fn merged(raw: &CombinedCredits) -> Vec<TmdbCredit> {
    let mut picked: Vec<Listed> = Vec::new();
    let mut at: HashMap<(u64, &str), usize> = HashMap::new();
    for (c, role) in listed(raw) {
        let key = (c.id, c.media_type.as_str());
        match at.get(&key) {
            Some(&i) => promote(&mut picked[i], (c, role)),
            None => {
                at.insert(key, picked.len());
                picked.push((c, role));
            }
        }
    }
    let mut credits: Vec<TmdbCredit> = picked
        .into_iter()
        .map(|(c, role)| credit_from(c, role))
        .collect();
    credits.sort_by_key(listing_order);
    credits
}

fn listed(raw: &CombinedCredits) -> impl Iterator<Item = Listed<'_>> {
    let cast = raw.cast.iter().map(|c| (c, "cast"));
    let crew = raw
        .crew
        .iter()
        .filter(|c| !is_thanks(c))
        .map(|c| (c, "crew"));
    cast.chain(crew).filter(|&(c, role)| listable(c, role))
}

fn listable(c: &RawCredit, role: &str) -> bool {
    let titled = c.media_type == "movie" || c.media_type == "tv";
    let guest = role == "cast" && c.media_type == "tv" && is_appearance(c.character.as_deref());
    titled && !guest
}

fn is_thanks(c: &RawCredit) -> bool {
    c.job
        .as_deref()
        .is_some_and(|job| job.to_ascii_lowercase().contains("thanks"))
}

fn promote<'a>(held: &mut Listed<'a>, other: Listed<'a>) {
    if held.1 == "crew" && rank(other.0) < rank(held.0) {
        *held = other;
    }
}

const NOTABLE: [&str; 6] = [
    "Director",
    "Creator",
    "Screenplay",
    "Writer",
    "Original Music Composer",
    "Producer",
];

fn rank(c: &RawCredit) -> usize {
    let job = c.job.as_deref().unwrap_or_default();
    NOTABLE
        .iter()
        .position(|notable| *notable == job)
        .unwrap_or(NOTABLE.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn credits(json: &str) -> Vec<TmdbCredit> {
        let raw: CombinedCredits = serde_json::from_str(json).expect("valid credits JSON");
        merged(&raw)
    }

    fn jobs(credits: &[TmdbCredit]) -> Vec<(&str, Option<&str>)> {
        credits
            .iter()
            .map(|c| (c.title.as_str(), c.job.as_deref()))
            .collect()
    }

    #[test]
    fn a_title_with_several_jobs_is_listed_once_under_the_most_notable() {
        let listed = credits(
            r#"{"crew":[
                {"id":1,"title":"Dune 3","media_type":"movie","job":"Screenplay"},
                {"id":1,"title":"Dune 3","media_type":"movie","job":"Director"},
                {"id":1,"title":"Dune 3","media_type":"movie","job":"Producer"},
                {"id":2,"title":"Sicario","media_type":"movie","job":"Camera Operator"},
                {"id":2,"title":"Sicario","media_type":"movie","job":"Producer"}]}"#,
        );

        assert_eq!(
            jobs(&listed),
            [("Dune 3", Some("Director")), ("Sicario", Some("Producer"))]
        );
    }

    #[test]
    fn a_thank_you_credit_is_not_the_persons_work() {
        let listed = credits(
            r#"{"crew":[
                {"id":1,"title":"Digger","media_type":"movie","job":"Thanks"},
                {"id":2,"title":"Thlipsi","media_type":"movie","job":"Special Thanks"},
                {"id":3,"title":"Dune","media_type":"movie","job":"Director"}]}"#,
        );

        assert_eq!(jobs(&listed), [("Dune", Some("Director"))]);
    }

    #[test]
    fn a_part_beats_a_job_and_a_talk_show_guest_spot_is_left_out() {
        let listed = credits(
            r#"{"cast":[
                {"id":1,"title":"Prisoners","media_type":"movie","character":"Loki"},
                {"id":9,"name":"Late Show","media_type":"tv","character":"Self"}],
               "crew":[
                {"id":1,"title":"Prisoners","media_type":"movie","job":"Director"}]}"#,
        );

        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].character.as_deref(), Some("Loki"));
        assert_eq!(listed[0].job, None);
    }

    #[test]
    fn each_job_yields_to_a_more_notable_one_whichever_is_named_first() {
        let kept = |first: &str, then: &str| {
            let job = |job: &str| {
                format!(r#"{{"id":1,"title":"Dune","media_type":"movie","job":"{job}"}}"#)
            };
            let listed = credits(&format!(r#"{{"crew":[{},{}]}}"#, job(first), job(then)));
            listed[0].job.clone().unwrap()
        };

        for pair in NOTABLE.windows(2) {
            assert_eq!(kept(pair[0], pair[1]), pair[0]);
            assert_eq!(kept(pair[1], pair[0]), pair[0]);
        }
        assert_eq!(kept("Gaffer", "Producer"), "Producer");
        assert_eq!(kept("Gaffer", "Editor"), "Gaffer");
    }

    #[test]
    fn only_films_and_shows_are_listed_and_only_a_show_has_guests() {
        let listed = credits(
            r#"{"cast":[
                {"id":1,"title":"Myself, the film","media_type":"movie","character":"Self"},
                {"id":2,"name":"Dark","media_type":"tv","character":"Jonas"},
                {"id":3,"name":"A book","media_type":"book","character":"Ishmael"}],
               "crew":[
                {"id":4,"name":"Late Show","media_type":"tv","job":"Director"}]}"#,
        );

        let mut ids: Vec<u64> = listed.iter().map(|c| c.tmdb_id).collect();
        ids.sort_unstable();
        assert_eq!(ids, [1, 2, 4]);
    }
}
