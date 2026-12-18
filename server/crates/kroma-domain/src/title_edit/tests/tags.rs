use super::*;

fn tagged(tags: &[&str]) -> TitleEdit {
    TitleEdit {
        tags: Some(tags.iter().map(ToString::to_string).collect()),
        ..Default::default()
    }
}

#[test]
fn the_tags_written_are_the_ones_the_title_shows() {
    let edit = tagged(&["Christmas", "Seen at Cannes"]);

    let (_, _, metadata) = written(&edit, Some(fetched()));

    let meta = metadata.expect("the fetched record");
    assert_eq!(meta.tags, vec!["Christmas", "Seen at Cannes"]);
    assert_eq!(meta.studios, vec!["Regency Enterprises", "Forward Pass"]);
}

#[test]
fn tags_written_for_a_title_never_matched_give_it_a_record() {
    let edit = tagged(&["Home videos"]);

    let (_, _, metadata) = written(&edit, None);

    assert_eq!(metadata.map(|meta| meta.tags), Some(vec!["Home videos".into()]));
}

#[test]
fn tidying_keeps_each_tag_once_whatever_its_case() {
    let edit = tagged(&[" Cult ", "", "cult", "Noir", "CULT"]);

    let tidied = edit.tidied();

    assert_eq!(tidied.tags, Some(vec!["Cult".into(), "Noir".into()]));
}

#[test]
fn tags_left_blank_follow_the_file_below() {
    let edit = tagged(&[" "]);

    let shown = edit.tidied().over(tagged(&["From the file"]));

    assert_eq!(shown.tags, Some(vec!["From the file".into()]));
}

#[test]
fn tags_fit_up_to_their_limits_and_are_clipped_past_them() {
    let most = TitleEdit {
        tags: Some((0..TAGS_MAX).map(|n| format!("{n:0>width$}", width = TAG_MAX)).collect()),
        ..Default::default()
    };
    let too_many = TitleEdit {
        tags: Some((0..=TAGS_MAX).map(|n| n.to_string()).collect()),
        ..Default::default()
    };
    let too_long = tagged(&[&"t".repeat(TAG_MAX + 1)]);

    let clipped = too_many.clone().clipped().tags.map(|tags| tags.len());
    let cut = too_long.clone().clipped().tags.map(|tags| tags[0].chars().count());

    assert!(most.fits());
    assert!(!too_many.fits());
    assert!(!too_long.fits());
    assert_eq!(clipped, Some(TAGS_MAX));
    assert_eq!(cut, Some(TAG_MAX));
}
