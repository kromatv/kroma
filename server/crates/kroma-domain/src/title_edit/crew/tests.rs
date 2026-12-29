use super::*;
use crate::Metadata;
use crate::title_edit::TitleEdit;

fn credit(name: &str, job: &str) -> CrewCredit {
    CrewCredit {
        name: name.into(),
        job: job.into(),
    }
}

fn member(name: &str, tmdb_id: u64, job: &str) -> CrewMember {
    CrewMember {
        name: name.into(),
        tmdb_id: Some(tmdb_id),
        job: job.into(),
        profile_url: Some(format!("/p/{tmdb_id}.jpg")),
    }
}

fn written(crew: &[CrewCredit]) -> TitleEdit {
    TitleEdit {
        crew: Some(crew.to_vec()),
        ..TitleEdit::default()
    }
}

fn dune() -> Metadata {
    Metadata {
        crew: vec![
            member("Denis Villeneuve", 1, "Director"),
            member("Jon Spaihts", 2, "Screenplay"),
            member("Eric Roth", 3, "Screenplay"),
        ],
        ..Metadata::blank()
    }
}

fn shown(meta: &Metadata) -> Vec<(&str, Option<u64>, &str)> {
    (meta.crew.iter())
        .map(|member| (member.name.as_str(), member.tmdb_id, member.job.as_str()))
        .collect()
}

#[test]
fn tidying_trims_each_person_and_keeps_one_job_of_theirs_once() {
    let crew = [
        credit(" Hans Zimmer ", " Original Music Composer "),
        credit("hans zimmer", "original music composer"),
        credit("Hans Zimmer", "Producer"),
        credit(" ", "Writer"),
        credit("Joe Walker", " "),
    ];

    let tidied = written(&crew).tidied();
    let blank = written(&[credit("", "Writer")]).tidied();

    assert_eq!(
        tidied.crew,
        Some(vec![
            credit("Hans Zimmer", "Original Music Composer"),
            credit("Hans Zimmer", "Producer"),
            credit("Joe Walker", ""),
        ])
    );
    assert_eq!(blank.crew, None);
}

#[test]
fn a_crew_fits_up_to_its_limits_and_is_cut_to_them_when_read() {
    let of = |name: usize, job: usize| credit(&"n".repeat(name), &"j".repeat(job));
    let numbered = |count: usize| -> Vec<CrewCredit> {
        (0..count)
            .map(|n| credit(&n.to_string(), "Writer"))
            .collect()
    };
    let longest = written(&[of(PERSON_MAX, ROLE_MAX)]);
    let long_name = written(&[of(PERSON_MAX + 1, 1)]);
    let long_job = written(&[of(1, ROLE_MAX + 1)]);

    let cut = |edit: &TitleEdit| edit.clone().clipped().crew;

    assert!(longest.fits());
    assert!(!long_name.fits());
    assert!(!long_job.fits());
    assert!(written(&numbered(CREW_MAX)).fits());
    assert!(!written(&numbered(CREW_MAX + 1)).fits());
    assert_eq!(cut(&long_name), Some(vec![of(PERSON_MAX, 1)]));
    assert_eq!(cut(&long_job), Some(vec![of(1, ROLE_MAX)]));
    assert_eq!(
        cut(&written(&numbered(CREW_MAX + 1))),
        Some(numbered(CREW_MAX))
    );
}

#[test]
fn a_crew_written_replaces_everybody_but_who_directed_and_keeps_the_people_it_named() {
    let mut meta = dune();
    let edit = written(&[
        credit("eric roth", "Writer"),
        credit("Denis Villeneuve", "Producer"),
        credit("Hans Zimmer", "Original Music Composer"),
    ]);

    edit.onto_metadata(&mut meta);

    assert_eq!(
        shown(&meta),
        [
            ("Denis Villeneuve", Some(1), "Director"),
            ("Eric Roth", Some(3), "Writer"),
            ("Denis Villeneuve", Some(1), "Producer"),
            ("Hans Zimmer", None, "Original Music Composer"),
        ]
    );
    assert_eq!(meta.crew[1].profile_url.as_deref(), Some("/p/3.jpg"));
}

#[test]
fn directors_and_a_crew_written_together_each_replace_their_own() {
    let mut meta = dune();
    let edit = TitleEdit {
        directors: Some(vec!["David Lynch".into()]),
        ..written(&[credit("Frank Herbert", "Writer")])
    };

    edit.onto_metadata(&mut meta);

    assert_eq!(
        shown(&meta),
        [
            ("David Lynch", None, "Director"),
            ("Frank Herbert", None, "Writer"),
        ]
    );
}

#[test]
fn a_crew_written_above_wins_and_one_below_fills_an_edit_without_one() {
    let file = written(&[credit("Jon Spaihts", "Writer")]);
    let hand = written(&[credit("Eric Roth", "Writer")]);

    let over_file = hand.clone().over(file.clone());
    let nothing_over_file = TitleEdit::default().over(file.clone());

    assert_eq!(over_file, hand);
    assert_eq!(nothing_over_file, file);
}

#[test]
fn a_person_written_without_a_job_reads_as_having_none() {
    let read: CrewCredit = serde_json::from_str(r#"{"name":"Joe Walker"}"#).unwrap();

    assert_eq!(read, credit("Joe Walker", ""));
}
