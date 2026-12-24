use super::*;

#[test]
fn a_name_of_its_own_is_kept() {
    let names = [
        "Book One: Water",
        "Livre 1 - L'eau",
        "水の巻",
        "Buch 1: Wasser",
        "Specials",
    ];

    let kept = names.map(|name| season_name(Some(name.into())));

    assert_eq!(kept, names.map(|name| Some(name.to_string())));
}

#[test]
fn a_name_that_only_numbers_the_season_is_none() {
    let names = [
        "Season 1",
        "Saison 01",
        "Staffel 2",
        "シーズン1",
        "第 1 季",
        "الموسم 2",
        "S01",
        "2. évad",
        "Seizoenreeks 3",
        "시즌 1 부",
        "3",
        "  ",
    ];

    let kept = names.map(|name| season_name(Some(name.into())));

    assert_eq!(kept, names.map(|_| None));
}

#[test]
fn a_name_with_two_numbers_is_kept() {
    let name = Some("Season 2: Part 1".to_string());

    let kept = season_name(name.clone());

    assert_eq!(kept, name);
}

#[test]
fn a_season_keeps_only_its_name_and_its_summary() {
    let edit = TitleEdit {
        title: Some("Book One: Water".into()),
        overview: Some("The Avatar returns.".into()),
        tagline: Some("Water.".into()),
        year: Some(2005),
        genres: Some(vec!["Animation".into()]),
        ..TitleEdit::default()
    };

    let season = edit.of_season();

    assert_eq!(
        season,
        TitleEdit {
            title: Some("Book One: Water".into()),
            overview: Some("The Avatar returns.".into()),
            ..TitleEdit::default()
        }
    );
}
