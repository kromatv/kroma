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
