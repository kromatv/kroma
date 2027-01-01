use super::super::super::{adapt, Accepts};
use super::*;
use crate::model::{Lead, SectionItem, Show};

const OLDER_APPS: [Option<&str>; 2] = [None, Some("hero,spotlight,collection,ranked,wide")];
const DAYS: std::ops::Range<i64> = 20_000..20_060;

fn title(metadata: Metadata) -> SectionItem {
    SectionItem::Show { show: Box::new(Show { metadata: Some(metadata), ..Show::default() }) }
}

fn pictured() -> Metadata {
    Metadata { backdrop_url: Some("/b.webp".into()), ..Metadata::default() }
}

fn told_and_pictured() -> SectionItem {
    title(Metadata { overview: Some("A heist.".into()), ..pictured() })
}

fn rail_of(item: SectionItem, count: usize) -> Section {
    Section::rail("genre:35", "Comedy".into(), None, vec![item; count])
}

fn worn_alone(section: &Section) -> HashSet<Layout> {
    DAYS.map(|day| dressed(vec![section.clone()], day)[0].layout).collect()
}

fn asking(id: &str, layout: Layout) -> Section {
    Section {
        layout,
        ..Section::rail(id, id.to_string(), None, vec![told_and_pictured(); 12])
    }
}

fn page() -> Vec<Section> {
    vec![
        asking("hero", Layout::Hero),
        asking("for-you", Layout::Stage),
        asking("trending", Layout::Ranked),
        asking("genre:35", Layout::Mosaic),
        asking("spotlight", Layout::Spotlight),
        asking("recent", Layout::Dense),
        asking("person:mann", Layout::Person),
        asking("recent-shows", Layout::Rail),
        asking("genre:18", Layout::Mosaic),
        asking("my-list", Layout::Shelf),
        asking("genre:27", Layout::Mosaic),
        asking("acclaimed", Layout::Lines),
        asking("person:nolan", Layout::Person),
        asking("quick", Layout::Ends),
        asking("watch-again", Layout::Rail),
    ]
}

fn dressed(mut sections: Vec<Section>, day: i64) -> Vec<Section> {
    dress(&mut sections, ("ada", day), &Shapes::new());
    sections
}

fn shapes(sections: &[Section]) -> Vec<Layout> {
    sections.iter().map(|section| section.layout).collect()
}

fn shape_of(sections: &[Section], id: &str) -> Layout {
    sections.iter().find(|section| section.id == id).expect("the section").layout
}

fn count(sections: &[Section], shape: Layout) -> usize {
    sections.iter().filter(|section| section.layout == shape).count()
}

#[test]
fn a_page_wears_the_same_shapes_all_day_and_others_the_next() {
    let days: HashSet<Vec<Layout>> = DAYS.map(|day| shapes(&dressed(page(), day))).collect();

    assert_eq!(shapes(&dressed(page(), 7)), shapes(&dressed(page(), 7)));
    assert!(days.len() > 30, "{} pages", days.len());
}

#[test]
fn a_shape_that_says_what_its_section_is_stays_with_the_first_that_asks_for_it() {
    for day in DAYS {
        let sections = dressed(page(), day);

        let kept = ["hero", "trending", "spotlight", "person:mann", "my-list", "quick"]
            .map(|id| shape_of(&sections, id));

        let own = [
            Layout::Hero,
            Layout::Ranked,
            Layout::Spotlight,
            Layout::Person,
            Layout::Shelf,
            Layout::Ends,
        ];
        assert_eq!(kept, own, "day {day}");
        assert_eq!(count(&sections, Layout::Person), 1, "day {day}");
    }
}

#[test]
fn the_shape_of_the_viewer_s_list_reaches_other_sections_too() {
    let others = DAYS.filter(|day| count(&dressed(page(), *day), Layout::Shelf) > 1).count();

    assert!(others > DAYS.count() / 2, "{others} days");
}

#[test]
fn the_first_section_to_take_any_shape_never_looks_the_same_two_days_in_a_row() {
    let worn: Vec<Layout> = DAYS.map(|day| shape_of(&dressed(page(), day), "for-you")).collect();

    assert!(worn.windows(2).all(|days| days[0] != days[1]), "{worn:?}");
    assert!(!worn.contains(&Layout::Rail), "{worn:?}");
}

#[test]
fn a_page_is_never_all_shapes_nor_all_rails() {
    let rails: Vec<usize> = DAYS.map(|day| count(&dressed(page(), day), Layout::Rail)).collect();

    assert!(rails.iter().all(|rails| (1..=7).contains(rails)), "{rails:?}");
}

#[test]
fn a_section_that_stays_keeps_its_shape_whatever_comes_or_goes_during_the_day() {
    for day in DAYS {
        let morning = dressed(page(), day);
        let worn: Shapes = morning.iter().map(|section| (section.id.clone(), section.layout)).collect();
        let mut evening = page();
        evening.remove(3);
        evening.insert(1, asking("because:ronin", Layout::Because));
        evening.insert(5, asking("genre:99", Layout::Mosaic));

        dress(&mut evening, ("ada", day), &worn);

        let stayed = evening.iter().filter(|section| worn.contains_key(&section.id));
        assert!(stayed.clone().all(|section| section.layout == worn[&section.id]), "day {day}");
        assert_eq!(stayed.count(), morning.len() - 1);
    }
}

#[test]
fn a_second_section_of_one_kind_gives_up_the_shape_of_that_kind_it_wore_alone() {
    let worn = Shapes::from([("person:nolan".into(), Layout::Person)]);
    let mut sections = [asking("person:mann", Layout::Person), asking("person:nolan", Layout::Person)];

    dress(&mut sections, ("ada", 20_000), &worn);

    assert_eq!(sections[0].layout, Layout::Person);
    assert_ne!(sections[1].layout, Layout::Person);
}

#[test]
fn a_page_never_stacks_two_tall_shapes() {
    for day in DAYS {
        let worn = shapes(&dressed(page(), day));

        let stacked = worn.windows(2).any(|pair| pair.iter().all(|shape| is_tall(*shape)));

        assert!(!stacked, "day {day}: {worn:?}");
    }
}

#[test]
fn an_app_from_before_these_shapes_gets_the_same_page_whatever_the_day() {
    let served = |day: i64, layouts: Option<&str>| {
        let sections = dressed(page(), day);
        serde_json::to_string(&adapt(&sections, &Accepts::parse(layouts))).unwrap()
    };

    for layouts in OLDER_APPS {
        let pages: HashSet<String> = DAYS.map(|day| served(day, layouts)).collect();

        assert_eq!(pages.len(), 1, "{layouts:?}");
    }
}

#[test]
fn a_section_gets_the_shapes_its_titles_have_the_picture_and_the_words_for() {
    let silent = title(pictured());
    let quoted = title(Metadata { tagline: Some("One last job.".into()), ..pictured() });
    let bare = title(Metadata { overview: Some("A heist.".into()), ..Metadata::default() });

    let worn = [silent, quoted, bare].map(|item| worn_alone(&rail_of(item, 12)));

    let pictures = [Layout::Stage, Layout::Shelf, Layout::Mosaic, Layout::Dense];
    assert_eq!(worn[0], HashSet::from(pictures));
    assert_eq!(worn[1], HashSet::from(DEALT.map(|(shape, _)| shape)));
    assert_eq!(worn[2], HashSet::from([Layout::Stage, Layout::Dense]));
}

#[test]
fn a_section_takes_no_shape_it_has_too_few_titles_to_fill() {
    let [pair, trio, seven, eight] = [2, 3, 7, 8].map(|count| worn_alone(&rail_of(told_and_pictured(), count)));

    assert_eq!(pair, HashSet::from([Layout::Rail]));
    assert!(trio.contains(&Layout::Stage));
    assert!(!seven.contains(&Layout::Dense));
    assert!(eight.contains(&Layout::Dense));
}

#[test]
fn a_section_that_says_why_it_or_its_titles_are_there_takes_a_shape_with_room_for_it() {
    let explained = Section { reason: Some("A saga".into()), ..asking("a", Layout::Rail) };
    let notes = [(String::new(), "Because you like heists".to_string())];
    let noted = Section { notes: notes.into(), ..asking("for-you", Layout::Stage) };

    assert_eq!(worn_alone(&explained), HashSet::from([Layout::Mosaic, Layout::Lines]));
    assert_eq!(worn_alone(&noted), HashSet::from([Layout::Stage, Layout::Mosaic, Layout::Shelf]));
}

#[test]
fn a_row_of_landscape_cards_stays_one_however_many_there_are() {
    let rows = ["resume", "channels"].map(|id| asking(id, Layout::Wide));

    assert_eq!(shapes(&dressed(rows.to_vec(), 1)), [Layout::Wide, Layout::Wide]);
}

#[test]
fn a_section_that_loses_its_shape_says_nothing_of_what_it_starts_from() {
    let lead = || Some(Lead::Title { entry: told_and_pictured() });
    let seeds = ["because:heat", "because:ronin"]
        .map(|id| Section { lead: lead(), ..asking(id, Layout::Because) });

    let sections = dressed(seeds.to_vec(), 1);

    let started: Vec<bool> = sections.iter().map(|section| section.lead.is_some()).collect();
    assert_eq!(started, [true, false]);
}
