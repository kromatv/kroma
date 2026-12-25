use tantivy::query::Query;
use tantivy::schema::Field;
use tantivy::{doc, DocAddress, Searcher};

use super::parse::{literal, Parsed, Role, Token};
use super::query::{build, is_common, Need};
use super::schema::{self, Fields};

type FieldOf = fn(&Fields) -> Field;

const TITLE: FieldOf = |f| f.title;
const CAST: FieldOf = |f| f.cast;
const OVERVIEW: FieldOf = |f| f.overview;

fn holding(field: FieldOf, texts: &[&str]) -> (Searcher, Fields) {
    let (schema, fields) = schema::build();
    let index = schema::new_index(schema);
    let mut writer = index.writer_with_num_threads(1, 15_000_000).unwrap();
    for text in texts {
        writer.add_document(doc!(field(&fields) => *text)).unwrap();
    }
    writer.commit().unwrap();
    (index.reader().unwrap().searcher(), fields)
}

fn asked(words: &[&str]) -> Parsed {
    literal(
        &words
            .iter()
            .map(|word| word.to_string())
            .collect::<Vec<_>>(),
    )
}

fn worth((field, text): (FieldOf, &str), parsed: &Parsed, common: &[bool]) -> f32 {
    let (searcher, fields) = holding(field, &[text]);
    let query: Box<dyn Query> = build(&fields, parsed, common, Need::AtLeast(1)).unwrap();
    let explained = query.explain(&searcher, DocAddress::new(0, 0));
    let score = explained.map_or(0.0, |found| found.value());
    (score * 100.0).round() / 100.0
}

#[test]
fn a_word_is_worth_what_its_field_is_and_how_closely_it_matches() {
    let exactly = |word, held| worth(held, &asked(&[word]), &[false]);

    assert_eq!(exactly("arrival", (TITLE, "Arrival")), 9.0 + 6.0 + 3.0);
    assert_eq!(exactly("arrival", (CAST, "Arrival")), 4.5 + 3.0 + 1.5);
    assert_eq!(exactly("arrival", (OVERVIEW, "Arrival")), 0.45 + 0.15);
    assert_eq!(exactly("ran", (TITLE, "Ran")), 9.0 + 3.0);
    assert_eq!(exactly("arrival", (TITLE, "Arrivals")), 6.0 + 3.0);
    assert_eq!(exactly("arirval", (TITLE, "Arrival")), 6.0);
    assert_eq!(exactly("arrival", (TITLE, "Arrivalists")), 3.0);
    assert_eq!(exactly("arrixal", (TITLE, "Arrivalists")), 0.0);
    assert_eq!(exactly("arrival", (OVERVIEW, "Arrivals")), 0.15);
}

#[test]
fn another_spelling_of_a_number_counts_in_a_name_and_not_in_a_synopsis() {
    let mut two = asked(&["2"]);
    two.tokens[0].aliases.push("ii".to_string());

    assert_eq!(worth((TITLE, "ii"), &two, &[false]), 6.0);
    assert_eq!(worth((OVERVIEW, "ii"), &two, &[false]), 0.0);
}

#[test]
fn a_common_word_counts_for_little_beside_one_that_means_something() {
    let year = Token {
        role: Role::Year(1999),
        ..asked(&["1999"]).tokens.remove(0)
    };
    let mut the_1999 = asked(&["the"]);
    the_1999.tokens.push(year);

    let the_arrival = asked(&["the", "arrival"]);
    assert_eq!(worth((TITLE, "The"), &the_arrival, &[true, false]), 0.6);
    assert_eq!(
        worth((TITLE, "Arrival"), &the_arrival, &[true, false]),
        18.0
    );
    assert_eq!(worth((TITLE, "The"), &the_1999, &[true, false]), 12.0);
}

#[test]
fn words_in_the_order_they_were_written_count_once_more_together() {
    let blade_runner = asked(&["blade", "runner"]);

    let written = worth((TITLE, "Blade Runner"), &blade_runner, &[false; 2]);
    let turned = worth((TITLE, "Runner Blade"), &blade_runner, &[false; 2]);

    assert_eq!((written, turned), (48.0, 36.0));
}

#[test]
fn a_word_is_common_past_three_titles_in_ten_of_a_catalogue_of_thirty() {
    let common = |held: usize, total: usize| {
        let texts: Vec<&str> = (0..total)
            .map(|n| if n < held { "the" } else { "film" })
            .collect();
        let (searcher, fields) = holding(TITLE, &texts);
        is_common(&searcher, &fields, "the")
    };

    assert!(common(10, 30));
    assert!(!common(9, 30));
    assert!(!common(29, 29));
}
