use super::*;
use crate::art_beside::{poster_of, source_of, Source, POSTER, STILL};
use crate::metadata_core::ITEM;
use crate::testing::{keep_beside, temp_pool, TempPool};

fn pool_with_files() -> TempPool {
    let pool = temp_pool("art-embedded");
    pool.get()
        .unwrap()
        .execute_batch(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t');
             INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m','movie','M','mkv','lib','t');
             INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('e','episode','E','mkv','lib','t');
             INSERT INTO files (id,item_id,abs_path,probed) VALUES ('f','m','/x/m.mkv',1);
             INSERT INTO files (id,item_id,abs_path,probed) VALUES ('g','e','/x/e.mkv',1);",
        )
        .unwrap();
    pool
}

fn poster(url: &str) -> Picture {
    Picture {
        role: POSTER,
        stream: 2,
        url: url.into(),
    }
}

#[test]
fn a_picture_found_inside_a_film_is_its_poster() {
    let pool = pool_with_files();

    replace(&pool, "f", &[poster("/api/images/embedded-a.webp")]).unwrap();

    assert_eq!(
        poster_of(&pool, ITEM, "m").unwrap().as_deref(),
        Some("/api/images/embedded-a.webp")
    );
}

#[test]
fn the_picture_beside_the_files_comes_before_the_one_inside() {
    let pool = pool_with_files();
    replace(&pool, "f", &[poster("/api/images/embedded-a.webp")]).unwrap();

    keep_beside(&pool, &[(ITEM, "m", POSTER)]);

    assert_eq!(
        poster_of(&pool, ITEM, "m").unwrap().as_deref(),
        Some("/api/images/beside-m-poster.webp")
    );
}

#[test]
fn a_probe_replaces_what_an_earlier_one_found_inside_the_file() {
    let pool = pool_with_files();
    replace(&pool, "f", &[poster("/api/images/embedded-a.webp")]).unwrap();

    replace(&pool, "f", &[]).unwrap();

    assert_eq!(poster_of(&pool, ITEM, "m").unwrap(), None);
}

#[test]
fn a_served_url_leads_back_to_its_video_and_its_stream() {
    let pool = pool_with_files();
    let still = Picture {
        role: STILL,
        stream: 3,
        url: "/api/images/embedded-b.webp".into(),
    };
    replace(&pool, "g", &[still]).unwrap();

    let source = source_of(&pool, "/api/images/embedded-b.webp").unwrap();

    assert_eq!(
        source,
        Some(Source {
            path: "/x/e.mkv".into(),
            role: STILL.into(),
            stream: Some(3),
        })
    );
}

#[test]
fn a_file_is_unread_until_its_pictures_are_read_even_when_it_has_none() {
    let pool = pool_with_files();
    let before = unread_files(&pool).unwrap();

    replace(&pool, "f", &[]).unwrap();

    assert_eq!(before.len(), 2);
    assert_eq!(
        unread_files(&pool).unwrap(),
        vec![("g".to_string(), "/x/e.mkv".to_string())]
    );
}

#[test]
fn a_file_of_an_episode_is_told_from_a_file_of_a_film() {
    let pool = pool_with_files();

    let episode = of_an_episode(&pool, "g").unwrap();
    let film = of_an_episode(&pool, "f").unwrap();

    assert!(episode);
    assert!(!film);
}

#[test]
fn the_pictures_of_a_file_that_is_gone_go_with_it() {
    let pool = pool_with_files();
    replace(&pool, "f", &[poster("/api/images/embedded-a.webp")]).unwrap();

    pool.get()
        .unwrap()
        .execute("DELETE FROM files WHERE id = 'f'", [])
        .unwrap();

    assert_eq!(poster_of(&pool, ITEM, "m").unwrap(), None);
    assert_eq!(
        source_of(&pool, "/api/images/embedded-a.webp").unwrap(),
        None
    );
}
