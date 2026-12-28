use super::*;

const WATER: &str = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<season>
    <title>Book One: Water</title>
    <plot>A boy is found in an iceberg.</plot>
    <seasonnumber>1</seasonnumber>
    <premiered>2005-02-21</premiered>
    <genre>Animation</genre>
    <uniqueid type="tmdb">3591</uniqueid>
</season>"#;

#[test]
fn a_season_s_file_gives_its_name_and_summary_alone() {
    let contents = parsed(WATER, SEASON);

    assert_eq!(
        contents,
        Contents {
            edit: TitleEdit {
                title: Some("Book One: Water".into()),
                overview: Some("A boy is found in an iceberg.".into()),
                ..TitleEdit::default()
            },
            ..Contents::default()
        }
    );
}

#[test]
fn a_season_s_file_that_only_numbers_it_gives_its_summary_alone() {
    let text = "<season><title>Season 1</title><plot>It begins.</plot></season>";

    let contents = parsed(text, SEASON);

    assert_eq!(
        (contents.edit.title, contents.edit.overview.as_deref()),
        (None, Some("It begins."))
    );
}

#[test]
fn a_season_s_file_with_no_title_gives_its_season_name() {
    let text = "<season><seasonname>Stone Ocean</seasonname></season>";

    let contents = parsed(text, SEASON);

    assert_eq!(contents.edit.title.as_deref(), Some("Stone Ocean"));
}

#[test]
fn a_season_s_file_on_disk_is_read_for_its_root() {
    let dir = kroma_testing::temp_dir("nfo");
    let path = dir.path().join("season.nfo");
    std::fs::write(&path, WATER).unwrap();

    let contents = read(&path, &[SEASON]);

    assert_eq!(contents.edit.title.as_deref(), Some("Book One: Water"));
}

fn named(text: &str) -> Vec<(u32, Option<String>, Option<String>)> {
    parsed(text, TVSHOW)
        .seasons
        .into_iter()
        .map(|(number, edit)| (number, edit.title, edit.overview))
        .collect()
}

#[test]
fn a_show_s_file_names_and_describes_its_seasons() {
    let seasons = named(
        r#"<tvshow><title>Avatar</title>
             <namedseason number="2"> Book Two: Earth </namedseason>
             <namedseason number="0">Shorts</namedseason>
             <seasonplot number="2">Aang looks for a teacher.</seasonplot>
             <seasonplot number="3">The Fire Nation wakes.</seasonplot></tvshow>"#,
    );

    let text = |text: &str| Some(text.to_string());
    assert_eq!(
        seasons,
        [
            (0, text("Shorts"), None),
            (
                2,
                text("Book Two: Earth"),
                text("Aang looks for a teacher.")
            ),
            (3, None, text("The Fire Nation wakes.")),
        ]
    );
}

#[test]
fn a_show_s_file_that_only_numbers_a_season_or_gives_no_number_names_none() {
    let seasons = named(
        r#"<tvshow><namedseason number="1">Season 1</namedseason>
             <namedseason number="two">Earth</namedseason>
             <namedseason>Fire</namedseason>
             <seasonplot number="4"> </seasonplot></tvshow>"#,
    );

    assert_eq!(seasons, []);
}
