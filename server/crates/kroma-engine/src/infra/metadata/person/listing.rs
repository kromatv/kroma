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

fn rank(c: &RawCredit) -> u8 {
    match c.job.as_deref() {
        Some("Director") => 0,
        Some("Creator") => 1,
        Some("Screenplay" | "Writer") => 2,
        Some("Original Music Composer") => 3,
        Some("Producer") => 4,
        _ => 5,
    }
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
}
