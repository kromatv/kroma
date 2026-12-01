use super::*;
use crate::db::testing::temp_pool;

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

fn ids(shows: &[Show]) -> Vec<&str> {
    shows.iter().map(|show| show.id.as_str()).collect()
}

#[test]
fn a_library_keeps_only_its_own_shows_in_title_order() {
    let pool = temp_pool("show-list-library");
    seed_show(&pool, "Dark", "a");
    seed_show(&pool, "Andor", "a");
    seed_show(&pool, "Severance", "b");
    let list = ShowList::new(&pool);

    let in_a = list.shows(&pool, Some("a")).unwrap();
    let every = list.shows(&pool, None).unwrap();

    assert_eq!(ids(&in_a), ["Andor", "Dark"]);
    assert_eq!(ids(&every), ["Andor", "Dark", "Severance"]);
}

#[test]
fn a_show_written_through_the_pool_is_listed_on_the_next_ask() {
    let pool = temp_pool("show-list-written");
    seed_show(&pool, "Dark", "a");
    let list = ShowList::new(&pool);

    let before = list.shows(&pool, None).unwrap();
    seed_show(&pool, "Andor", "a");
    let after = list.shows(&pool, None).unwrap();

    assert_eq!(ids(&before), ["Dark"]);
    assert_eq!(ids(&after), ["Andor", "Dark"]);
}

#[test]
fn a_subtitle_downloaded_after_the_first_ask_is_read_on_the_next() {
    let pool = temp_pool("show-list-languages");
    seed_show(&pool, "Dark", "a");
    let conn = pool.get().unwrap();
    conn.execute(
        "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
         VALUES ('e1','episode','Ep','mkv','a','Dark',1,1,'t')",
        [],
    )
    .unwrap();
    drop(conn);
    let list = ShowList::new(&pool);

    let before = list.languages(&pool).unwrap();
    pool.get()
        .unwrap()
        .execute(
            "INSERT INTO downloaded_subtitles (id,item_id,language,label,provider,path,created_at) \
             VALUES ('d1','e1','fre','French','os','/s.srt','t')",
            [],
        )
        .unwrap();
    let after = list.languages(&pool).unwrap();

    assert!(before.is_empty());
    assert_eq!(after["Dark"].all.subtitles, ["fre"]);
}
