use super::*;
use crate::db::testing::temp_pool;
use crate::services::sent_json::Encoding;
use crate::test_support::tables::{tables_read, unwatched};

fn seed_show(pool: &Pool, id: &str, library: &str) {
    let conn = pool.get().unwrap();
    conn.execute(
        "INSERT OR IGNORE INTO libraries (id,name,kind,path,added_at) VALUES (?1,?1,'shows','/x','t')",
        [library],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO shows (id,library,title,added_at) VALUES (?1,?2,?1,'t')",
        [id, library],
    )
    .unwrap();
}

fn seed_movie(pool: &Pool, id: &str) {
    let conn = pool.get().unwrap();
    pool.execute(
        "INSERT OR IGNORE INTO libraries (id,name,kind,path,added_at) VALUES ('m','m','movies','/x','t')",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO items (id,kind,title,container,library,added_at,metadata) \
         VALUES (?1,'movie',?1,'mkv','m','t',json_object('tmdbId',1,'tmdbUrl','x','genres',json_array(),'title',?1))",
        [id],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO files (id,item_id,abs_path) VALUES (?1 || '-f',?1,'/m/' || ?1 || '.mkv')",
        [id],
    )
    .unwrap();
}

fn translate(pool: &Pool, id: &str, title: &str) {
    pool.execute(
        "INSERT INTO translations (subject_kind,subject_id,lang,source,data,updated_at) \
             VALUES ('item',?1,'fr','tmdb',json_object('title',?2),0)",
        [id, title],
    )
    .unwrap();
}

fn ids(shows: &[Show]) -> Vec<&str> {
    shows.iter().map(|show| show.id.as_str()).collect()
}

fn rate(pool: &Pool, id: &str) {
    pool.execute(
        "UPDATE items SET metadata = json_set(metadata, \
             '$.ratings', json('{\"FR\":\"12\",\"US\":\"R\"}'), \
             '$.ageRating', json('{\"label\":\"R\",\"country\":\"US\",\"borrowed\":false}')) \
             WHERE id = ?1",
        [id],
    )
    .unwrap();
}

fn titles(movies: &[MediaCard]) -> Vec<&str> {
    movies
        .iter()
        .filter_map(|card| card.metadata.as_ref()?.title.as_deref())
        .collect()
}

fn read_by(locale: &'static str, reader: &str) -> ListedFor {
    ListedFor {
        locale,
        reader: reader.into(),
        server: "US".into(),
    }
}

fn sent(list: &SentJson) -> serde_json::Value {
    serde_json::from_slice(&list.in_encoding(Encoding::Identity)).unwrap()
}

#[test]
fn a_library_keeps_only_its_own_shows_in_title_order() {
    let pool = temp_pool("show-list-library");
    seed_show(&pool, "Dark", "a");
    seed_show(&pool, "Andor", "a");
    seed_show(&pool, "Severance", "b");
    let list = Listings::new(&pool);

    let in_a = list.shows(&pool, Some("a"), "en").unwrap();
    let every = list.shows(&pool, None, "en").unwrap();

    assert_eq!(ids(&in_a), ["Andor", "Dark"]);
    assert_eq!(ids(&every), ["Andor", "Dark", "Severance"]);
}

#[test]
fn a_show_written_through_the_pool_is_listed_on_the_next_ask() {
    let pool = temp_pool("show-list-written");
    seed_show(&pool, "Dark", "a");
    let list = Listings::new(&pool);

    let before = list.shows(&pool, None, "en").unwrap();
    seed_show(&pool, "Andor", "a");
    let after = list.shows(&pool, None, "en").unwrap();

    assert_eq!(ids(&before), ["Dark"]);
    assert_eq!(ids(&after), ["Andor", "Dark"]);
}

#[test]
fn a_subtitle_downloaded_after_the_first_ask_is_read_on_the_next() {
    let pool = temp_pool("show-list-languages");
    seed_show(&pool, "Dark", "a");
    pool.execute(
        "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
         VALUES ('e1','episode','Ep','mkv','a','Dark',1,1,'t')",
        [],
    )
    .unwrap();
    let list = Listings::new(&pool);

    let before = list.show_languages(&pool).unwrap();
    pool.execute(
        "INSERT INTO downloaded_subtitles (id,item_id,language,label,provider,path,created_at) \
             VALUES ('d1','e1','fre','French','os','/s.srt','t')",
        [],
    )
    .unwrap();
    let after = list.show_languages(&pool).unwrap();

    assert!(before.is_empty());
    assert_eq!(after["Dark"].all.subtitles, ["fre"]);
}

#[test]
fn each_language_is_listed_with_its_own_titles() {
    let pool = temp_pool("listings-movie-languages");
    seed_movie(&pool, "Arrival");
    translate(&pool, "Arrival", "Premier contact");
    let list = Listings::new(&pool);

    let french = list.movie_cards(&pool, "fr").unwrap();
    let english = list.movie_cards(&pool, "en").unwrap();

    assert_eq!(titles(&french), ["Premier contact"]);
    assert_eq!(titles(&english), ["Arrival"]);
}

#[test]
fn the_film_list_read_where_its_badges_are_written_is_the_cards_themselves() {
    let pool = temp_pool("listings-movie-json");
    seed_movie(&pool, "Arrival");
    translate(&pool, "Arrival", "Premier contact");
    rate(&pool, "Arrival");
    let list = Listings::new(&pool);

    let held = list.movie_list(&pool, &read_by("fr", "US")).unwrap();
    let cards = list.movie_cards(&pool, "fr").unwrap();

    assert_eq!(sent(&held), serde_json::to_value(&*cards).unwrap());
    assert_eq!(sent(&held)[0]["metadata"]["title"], "Premier contact");
}

#[test]
fn the_film_list_of_a_reader_of_another_country_shows_that_countrys_badges() {
    let pool = temp_pool("listings-movie-badges");
    seed_movie(&pool, "Arrival");
    rate(&pool, "Arrival");
    let list = Listings::new(&pool);

    let french = list.movie_list(&pool, &read_by("en", "FR")).unwrap();
    let american = list.movie_list(&pool, &read_by("en", "US")).unwrap();

    let badge = |list: &SentJson| sent(list)[0]["metadata"]["ageRating"].clone();
    assert_eq!(
        badge(&french),
        serde_json::json!({ "label": "12", "country": "FR", "borrowed": false })
    );
    assert_eq!(badge(&american)["country"], "US");
}

#[test]
fn a_film_list_asked_for_makes_no_compressed_form_until_one_is_asked_for() {
    let pool = temp_pool("listings-movie-lazy");
    seed_movie(&pool, "Arrival");
    let list = Listings::new(&pool);

    let held = list.movie_list(&pool, &read_by("en", "US")).unwrap();

    assert!(!held.holds(Encoding::Brotli));
    assert!(!held.holds(Encoding::Gzip));
}

#[test]
fn a_translation_written_after_the_first_ask_is_read_on_the_next() {
    let pool = temp_pool("listings-movie-translated");
    seed_movie(&pool, "Arrival");
    let list = Listings::new(&pool);

    let before = list.movie_cards(&pool, "fr").unwrap();
    translate(&pool, "Arrival", "Premier contact");
    let after = list.movie_cards(&pool, "fr").unwrap();

    assert_eq!(titles(&before), ["Arrival"]);
    assert_eq!(titles(&after), ["Premier contact"]);
}

#[test]
fn a_subtitle_file_downloaded_after_the_first_ask_is_read_on_the_next() {
    let pool = temp_pool("listings-subtitle-files");
    seed_movie(&pool, "Arrival");
    let list = Listings::new(&pool);

    let before = list.movie_cards(&pool, "en").unwrap();
    pool.execute(
        "INSERT INTO downloaded_subtitles (id,item_id,language,label,provider,path,created_at) \
             VALUES ('d1','Arrival','fre','French','os','/s.srt','t')",
        [],
    )
    .unwrap();
    let after = list.movie_cards(&pool, "en").unwrap();

    assert!(before[0].languages.subtitles.is_empty());
    assert_eq!(after[0].languages.subtitles, ["fre"]);
}

fn held<K: Eq + std::hash::Hash + Clone, T>(
    watched: &WatchedBy<K, T>,
    pool: &Pool,
    key: K,
) -> Result<Arc<T>> {
    watched.get(pool, key, |_| anyhow::bail!("read by the caller"))
}

#[test]
fn a_listing_asked_for_is_read_again_before_the_next_ask() {
    let pool = temp_pool("listings-read-ahead");
    seed_movie(&pool, "Arrival");
    seed_show(&pool, "Dark", "a");
    let list = Listings::new(&pool);
    list.movie_list(&pool, &read_by("fr", "US")).unwrap();
    list.shows(&pool, None, "fr").unwrap();
    translate(&pool, "Arrival", "Premier contact");

    list.read_ahead(&pool).unwrap();
    let movies = held(&list.movie_cards, &pool, "fr").unwrap();
    let whole = held(&list.movie_lists, &pool, read_by("fr", "US")).unwrap();

    assert_eq!(titles(&movies), ["Premier contact"]);
    assert_eq!(sent(&whole)[0]["metadata"]["title"], "Premier contact");
    assert!(whole.holds(Encoding::Brotli) && whole.holds(Encoding::Gzip));
    assert_eq!(ids(&held(&list.shows, &pool, "fr").unwrap()), ["Dark"]);
}

#[test]
fn a_start_reads_every_listing_in_each_language_it_is_given() {
    let pool = temp_pool("listings-read-in");
    seed_movie(&pool, "Arrival");
    translate(&pool, "Arrival", "Premier contact");
    let list = Listings::new(&pool);

    let lists = BTreeSet::from([read_by("fr", "FR")]);
    list.read_in(&pool, &BTreeSet::from(["fr"]), &lists)
        .unwrap();
    let movies = held(&list.movie_cards, &pool, "fr").unwrap();
    let whole = held(&list.movie_lists, &pool, read_by("fr", "FR")).unwrap();

    assert_eq!(titles(&movies), ["Premier contact"]);
    assert!(whole.holds(Encoding::Brotli) && whole.holds(Encoding::Gzip));
    assert!(held(&list.shows, &pool, "fr").is_ok());
    assert!(held(&list.movie_cards, &pool, "en").is_err());
}

#[test]
fn the_generation_moves_with_a_write_to_any_table_a_listing_reads() {
    let pool = temp_pool("listings-generation");
    seed_movie(&pool, "Arrival");
    let list = Listings::new(&pool);
    let start = list.generation();

    translate(&pool, "Arrival", "Premier contact");

    assert_ne!(list.generation(), start);
}

#[test]
fn the_size_of_the_library_is_counted_again_once_a_title_comes() {
    kroma_perf::install();
    let pool = crate::db::testing::temp_pool("listings-counts");
    let listings = Listings::new(&pool);
    seed_movie(&pool, "one");

    let before = listings.counts(&pool).unwrap();
    seed_movie(&pool, "two");
    let after = listings.counts(&pool).unwrap();
    let read = tables_read(&pool, "listings.test.counts", || {
        db::counts(&pool).unwrap();
    });

    assert_eq!((before.1, after.1), (1, 2));
    assert_eq!(unwatched(&read, db::COUNTED_FROM), [""; 0]);
}
