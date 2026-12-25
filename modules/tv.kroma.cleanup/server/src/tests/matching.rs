use super::*;

#[kroma::test]
async fn a_film_goes_thirty_days_after_somebody_finished_it() {
    let house = House::new();
    house.rule("films", 30).await;

    let unwatched = house.proposed().await;
    house.watched("ana", ALIEN, 29);
    let recent = house.proposed().await;
    house.watched("ana", ALIEN, 30);
    let old = house.proposals().await;

    assert_eq!(unwatched, [""; 0]);
    assert_eq!(recent, [""; 0]);
    let alien = &old[0];
    assert_eq!(alien["title"]["item"], ALIEN);
    assert_eq!(alien["title"]["year"], 1979);
    assert_eq!(alien["title"]["poster"], "/api/images/alien.webp");
    assert_eq!(alien["days"], 30);
    assert_eq!((&alien["size"], &alien["frees"]), (&json!(10), &json!(10)));
}

#[kroma::test]
async fn a_film_somebody_played_since_waits_again() {
    let house = House::new();
    house.rule("films", 30).await;
    house.watched("ana", ALIEN, 100);
    house.core(
        "INSERT INTO play_history (id,user_id,item_id,kind,title,started_at,ended_at) \
         VALUES ('h1','ben','alien','movie','Alien',0,unixepoch() * 1000)",
    );

    let after_a_moment = house.proposed().await;
    house.core("DELETE FROM play_history");
    let without_it = house.proposed().await;

    assert_eq!(after_a_moment, [""; 0]);
    assert_eq!(without_it, [ALIEN]);
}

#[kroma::test]
async fn a_film_started_again_by_who_finished_it_is_not_kept_for_them() {
    let house = House::new();
    house.rule("films", 30).await;
    house.watched("ana", ALIEN, 100);
    house.stopped("ana", ALIEN, (40, 60));

    assert_eq!(house.proposed().await, [ALIEN]);
}

#[kroma::test]
async fn a_film_somebody_is_halfway_through_is_kept_for_ninety_days() {
    let house = House::new();
    house.rule("films", 30).await;
    house.watched("ana", ALIEN, 100);

    house.stopped("ben", ALIEN, (40, 60));
    let still_theirs = house.proposed().await;
    house.core("DELETE FROM progress");
    house.stopped("ben", ALIEN, (40, 90));
    let given_up = house.proposed().await;

    assert_eq!(still_theirs, [""; 0]);
    assert_eq!(given_up, [ALIEN]);
}

#[kroma::test]
async fn a_film_opened_for_a_moment_is_not_kept() {
    let house = House::new();
    house.rule("films", 30).await;
    house.watched("ana", ALIEN, 100);
    house.stopped("ben", ALIEN, (2, 60));

    assert_eq!(house.proposed().await, [ALIEN]);
}

#[kroma::test]
async fn an_episode_waits_for_everyone_following_the_show() {
    let house = House::new();
    house.rule("shows", 30).await;
    for episode in [PILOT, SECOND, THIRD] {
        house.watched("ana", episode, 50);
    }
    house.watched("ben", PILOT, 50);

    let behind = house.proposed().await;
    house.core("DELETE FROM watched WHERE user_id = 'ben'");
    house.watched("ben", PILOT, 120);
    let given_up = house.proposed().await;

    assert_eq!(behind, [PILOT]);
    assert_eq!(given_up, [PILOT, SECOND, THIRD]);
}

#[kroma::test]
async fn an_episode_waits_for_the_person_halfway_through_another() {
    let house = House::new();
    house.rule("shows", 30).await;
    house.watched("ana", PILOT, 50);
    house.watched("ana", SECOND, 50);
    house.stopped("ben", SECOND, (50, 50));

    assert_eq!(house.proposed().await, [""; 0]);
}

#[kroma::test]
async fn a_saved_title_waits_for_who_saved_it_however_long_that_takes() {
    let house = House::new();
    house.rule("films", 30).await;
    house.rule("shows", 30).await;
    for item in [ALIEN, PILOT, SECOND] {
        house.watched("ana", item, 100);
    }
    house.saved("ana", ALIEN);
    house.saved("ben", "lost");

    let saved = house.proposed().await;
    house.watched("ben", PILOT, 100);
    let one_seen = house.proposed().await;
    house.saved("ben", ALIEN);
    let film_too = house.proposed().await;

    assert_eq!(saved, [ALIEN]);
    assert_eq!(one_seen, [ALIEN, PILOT]);
    assert_eq!(film_too, [PILOT]);
}

#[kroma::test]
async fn what_an_open_request_asks_for_waits_until_it_is_settled() {
    let house = House::new();
    house.rule("films", 30).await;
    house.rule("shows", 30).await;
    for item in [ALIEN, PILOT, SECOND, THIRD] {
        house.watched("ana", item, 100);
    }
    let ask = |id: &str, rest: &str| {
        format!(
            "INSERT INTO requests (id,title,created_at,updated_at,kind,tmdb_id,seasons,episodes,status) \
             VALUES ('{id}','x',1,1,{rest})"
        )
    };

    house.core(&ask("film", "'movie',348,NULL,NULL,'approved'"));
    let film = house.proposed().await;
    house.core(&ask(
        "season",
        "'show',4607,'[2]',NULL,'partially_available'",
    ));
    let season = house.proposed().await;
    house.core(&ask(
        "episode",
        r#"'show',4607,NULL,'[{"season":1,"episode":2}]','pending'"#,
    ));
    let episode = house.proposed().await;
    house.core(&ask("show", "'show',4607,NULL,NULL,'pending'"));
    let show = house.proposed().await;
    house.core("UPDATE requests SET status = 'available' WHERE id = 'film'");
    house.core("UPDATE requests SET status = 'denied' WHERE id <> 'film'");
    let settled = house.proposed().await;

    assert_eq!(film, [PILOT, SECOND, THIRD]);
    assert_eq!(season, [PILOT, SECOND]);
    assert_eq!(episode, [PILOT]);
    assert_eq!(show, [""; 0]);
    assert_eq!(settled, [ALIEN, PILOT, SECOND, THIRD]);
}

#[kroma::test]
async fn what_is_being_downloaded_waits_until_the_download_is_settled() {
    let house = House::new();
    house.rule("films", 30).await;
    house.rule("shows", 30).await;
    for item in [ALIEN, PILOT, SECOND, THIRD] {
        house.watched("ana", item, 100);
    }
    let download = |id: &str, rest: &str| {
        format!(
            "INSERT INTO downloads (id,client_id,client_ref,release_title,magnet_or_url,grabbed_at,\
                                    status,kind,tmdb_id,season,episodes) \
             VALUES ('{id}','c','{id}','x','x',1,{rest})"
        )
    };

    house.core(&download("film", "'downloading','movie',348,NULL,NULL"));
    house.core(&download("other", "'queued','movie',349,NULL,NULL"));
    let film = house.proposed().await;
    house.core(&download("episode", "'queued','episode',4607,1,'[2]'"));
    let episode = house.proposed().await;
    house.core(&download("season", "'completed','show',4607,2,NULL"));
    let season = house.proposed().await;
    house.core("UPDATE downloads SET status = 'imported'");
    let settled = house.proposed().await;

    assert_eq!(film, [PILOT, SECOND, THIRD]);
    assert_eq!(episode, [PILOT, THIRD]);
    assert_eq!(season, [PILOT]);
    assert_eq!(settled, [ALIEN, PILOT, SECOND, THIRD]);
}

#[kroma::test]
async fn a_file_of_two_episodes_waits_for_a_download_of_either() {
    let house = House::new();
    house.rule("shows", 30).await;
    house.watched("ana", PILOT, 100);
    house.core(&format!(
        "UPDATE items SET episode_end = 2 WHERE id = '{PILOT}'"
    ));
    let free = house.proposed().await;

    house.core(
        "INSERT INTO downloads (id,client_id,client_ref,release_title,magnet_or_url,grabbed_at,\
                                status,kind,tmdb_id,season,episodes) \
         VALUES ('second','c','second','x','x',1,'queued','episode',4607,1,'[2]')",
    );
    let awaited = house.proposed().await;

    assert_eq!(free, [PILOT]);
    assert_eq!(awaited, [""; 0]);
}

#[kroma::test]
async fn a_title_with_no_file_left_is_not_proposed() {
    let house = House::new();
    house.rule("films", 30).await;
    house.rule("shows", 30).await;
    house.watched("ana", ALIEN, 100);
    house.watched("ana", PILOT, 100);
    std::fs::remove_file(house.at("films/Alien (1979)/Alien.mkv")).unwrap();
    house.core("UPDATE items SET absent_since = 1 WHERE id = 'lost-1-1'");

    assert_eq!(house.proposed().await, [""; 0]);
}

#[kroma::test]
async fn a_file_a_download_still_holds_frees_nothing() {
    let house = House::new();
    house.rule("films", 30).await;
    house.watched("ana", ALIEN, 100);
    let film = house.at("films/Alien (1979)/Alien.mkv");
    std::fs::hard_link(film, house.at("held-by-the-client.mkv")).unwrap();
    house.file(ALIEN, "films/Alien (1979)/Alien 4K.mkv");

    let listed = house.proposals().await;

    let alien = &listed[0];
    assert_eq!((&alien["size"], &alien["frees"]), (&json!(20), &json!(10)));
}
