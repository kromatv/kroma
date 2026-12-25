use super::*;

async fn all_watched() -> House {
    let house = House::new();
    house.rule("films", 30).await;
    house.rule("shows", 30).await;
    for item in [ALIEN, PILOT, SECOND, THIRD] {
        house.watched("ana", item, 100);
    }
    house
}

async fn keep(house: &House, body: Value) {
    house.app.post("/keeps", body).await.expect(204);
}

#[kroma::test]
async fn a_film_a_season_and_an_episode_marked_to_keep_are_not_proposed() {
    let house = all_watched().await;

    keep(&house, json!({ "kind": "movie", "id": ALIEN })).await;
    let film = house.proposed().await;
    keep(&house, json!({ "kind": "episode", "id": SECOND })).await;
    let episode = house.proposed().await;
    keep(
        &house,
        json!({ "kind": "season", "id": "lost", "season": 2 }),
    )
    .await;
    let season = house.proposed().await;

    assert_eq!(film, [PILOT, SECOND, THIRD]);
    assert_eq!(episode, [PILOT, THIRD]);
    assert_eq!(season, [PILOT]);
}

#[kroma::test]
async fn a_mark_is_listed_once_and_taken_off() {
    let house = all_watched().await;
    keep(&house, json!({ "kind": "show", "id": "lost" })).await;
    keep(&house, json!({ "kind": "show", "id": "lost" })).await;
    let while_kept = house.proposed().await;

    let kept: Value = house.app.get("/keeps").await.json();
    let key = kept[0]["key"].as_str().unwrap();
    house.app.delete(&format!("/keeps/{key}")).await.expect(204);
    let after = house.proposed().await;

    assert_eq!(while_kept, [ALIEN]);
    assert_eq!(kept.as_array().unwrap().len(), 1);
    assert_eq!(
        (&kept[0]["kind"], &kept[0]["title"]),
        (&json!("show"), &json!("Lost"))
    );
    assert!(kept[0]["keptAt"].as_i64().unwrap() > 0);
    assert_eq!(after, [ALIEN, PILOT, SECOND, THIRD]);
}

#[kroma::test]
async fn what_the_catalog_does_not_hold_cannot_be_kept() {
    let house = House::new();
    let mut answers = Vec::new();

    for body in [
        json!({ "kind": "movie", "id": "gone" }),
        json!({ "kind": "show", "id": "gone" }),
        json!({ "kind": "season", "id": "lost" }),
        json!({ "kind": "library", "id": "films" }),
    ] {
        answers.push(house.app.post("/keeps", body).await.status().as_u16());
    }

    assert_eq!(answers, [404, 404, 400, 400]);
}

#[kroma::test]
async fn the_menu_of_a_title_marks_it_and_says_which() {
    let house = all_watched().await;
    let press = |kind: &str, id: &str| {
        let slot = if kind == "episode" {
            "episode.actions"
        } else {
            "title.actions"
        };
        json!({ "slot": slot, "kind": kind, "id": id })
    };

    let film = house.app.post("/actions/keep", press("movie", ALIEN)).await;
    house
        .app
        .post("/actions/keep", press("episode", PILOT))
        .await
        .expect(200);
    let left = house.proposed().await;
    house
        .app
        .post("/actions/keep", press("show", "lost"))
        .await
        .expect(200);

    let said: Value = film.expect(200).json();
    assert_eq!(
        said,
        json!({ "notice": { "key": "actions.kept", "params": { "title": ALIEN } } })
    );
    assert_eq!(left, [SECOND, THIRD]);
    assert_eq!(house.proposed().await, [""; 0]);
}
