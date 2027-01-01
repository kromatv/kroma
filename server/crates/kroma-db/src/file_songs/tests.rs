use super::*;
use crate::testing::{TempPool, temp_pool};

const FILM_AND_EPISODE: &str = "
    INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t');
    INSERT INTO shows (id,title,library,added_at) VALUES ('s','S','lib','t');
    INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m','movie','M','mkv','lib','t');
    INSERT INTO items (id,kind,title,container,library,show_id,added_at)
        VALUES ('e','episode','E','mkv','lib','s','t');
    INSERT INTO files (id,item_id,abs_path) VALUES ('mf','m','/x/m.mkv');
    INSERT INTO files (id,item_id,abs_path) VALUES ('ef','e','/x/e.mkv');
    INSERT INTO metadata_core (subject_kind,subject_id,imdb_id,updated_at) VALUES ('item','m','tt0055031',1);
    INSERT INTO metadata_core (subject_kind,subject_id,imdb_id,updated_at) VALUES ('show','s','tt0944947',1);";

fn pool_with_files() -> TempPool {
    let pool = temp_pool("songs");
    pool.sql(FILM_AND_EPISODE);
    pool
}

fn song(title: &str, start_ms: u64) -> SongHeard {
    SongHeard {
        title: title.into(),
        artist: Some("Annette Hanshaw".into()),
        start_ms,
        end_ms: start_ms + 60_000,
    }
}

#[test]
fn a_file_nobody_listened_to_answers_nothing_and_a_silent_one_an_empty_list() {
    let pool = pool_with_files();
    set_file_songs(&pool, "mf", &[]).unwrap();

    let silent = file_songs(&pool, "mf").unwrap();
    let waiting = file_songs(&pool, "ef").unwrap();

    assert_eq!((silent, waiting), (Some(Vec::new()), None));
}

#[test]
fn what_was_heard_last_takes_the_place_of_what_was_kept() {
    let pool = pool_with_files();
    set_file_songs(&pool, "mf", &[song("Mean to Me", 0)]).unwrap();
    let heard = [song("Daddy Won't You Please Come Home", 90_000), song("Lover Come Back", 400_000)];

    set_file_songs(&pool, "mf", &heard).unwrap();

    assert_eq!(file_songs(&pool, "mf").unwrap(), Some(heard.to_vec()));
}

#[test]
fn the_songs_of_a_file_that_is_gone_are_forgotten() {
    let pool = pool_with_files();
    set_file_songs(&pool, "mf", &[song("Mean to Me", 0)]).unwrap();

    pool.sql("DELETE FROM files WHERE id = 'mf'");

    assert_eq!(file_songs(&pool, "mf").unwrap(), None);
}

#[test]
fn a_film_has_its_own_number_and_an_episode_the_one_of_its_series() {
    let pool = pool_with_files();

    let all = imdb_numbers(&pool).unwrap();
    let film = imdb_number(&pool, "m").unwrap();
    let episode = imdb_number(&pool, "e").unwrap();

    assert_eq!((all["m"].as_str(), all["e"].as_str()), ("tt0055031", "tt0944947"));
    assert_eq!(film.as_deref(), Some("tt0055031"));
    assert_eq!(episode.as_deref(), Some("tt0944947"));
}

#[test]
fn a_title_no_provider_gave_a_number_has_none() {
    let pool = pool_with_files();
    pool.sql("UPDATE metadata_core SET imdb_id = NULL WHERE subject_id = 's'");

    let all = imdb_numbers(&pool).unwrap();
    let episode = imdb_number(&pool, "e").unwrap();

    assert_eq!((all.len(), episode), (1, None));
}
