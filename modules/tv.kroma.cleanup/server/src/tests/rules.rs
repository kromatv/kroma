use super::*;

#[kroma::test]
async fn every_library_is_listed_and_none_has_a_rule_until_an_admin_writes_one() {
    let house = House::new();

    let before: Value = house.app.get("/rules").await.json();
    house.rule("films", 14).await;
    let after: Value = house.app.get("/rules").await.json();

    let shows = json!({ "id": "shows", "name": "Shows", "days": null, "paused": false });
    assert_eq!(before[1], shows);
    assert_eq!(before[0]["days"], Value::Null);
    assert_eq!(
        after,
        json!([{ "id": "films", "name": "Films", "days": 14, "paused": false }, shows])
    );
}

#[kroma::test]
async fn nothing_is_proposed_without_a_rule() {
    let house = House::new();
    house.watched("ana", ALIEN, 400);

    assert_eq!(house.proposed().await, [""; 0]);
}

#[kroma::test]
async fn a_rule_changed_paused_or_deleted_counts_from_then_on() {
    let house = House::new();
    house.watched("ana", ALIEN, 40);
    house.rule("films", 30).await;
    let matched = house.proposed().await;

    house.rule("films", 60).await;
    let too_soon = house.proposed().await;
    let paused = json!({ "days": 30, "paused": true });
    house.app.put("/rules/films", paused).await.expect(204);
    let while_paused = house.proposed().await;
    house.app.delete("/rules/films").await.expect(204);
    let deleted = house.proposed().await;

    assert_eq!(matched, [ALIEN]);
    assert_eq!(too_soon, [""; 0]);
    assert_eq!(while_paused, [""; 0]);
    assert_eq!(deleted, [""; 0]);
}

#[kroma::test]
async fn a_rule_covers_its_own_library_only() {
    let house = House::new();
    house.watched("ana", ALIEN, 40);
    house.watched("ana", PILOT, 40);

    house.rule("shows", 30).await;

    assert_eq!(house.proposed().await, [PILOT]);
}

#[kroma::test]
async fn a_rule_asks_for_a_library_that_exists_and_at_least_a_day() {
    let house = House::new();
    let days = |days: i64| json!({ "days": days, "paused": false });

    let answers = [
        house.app.put("/rules/music", days(30)).await.status(),
        house.app.put("/rules/films", days(0)).await.status(),
        house.app.put("/rules/films", days(3651)).await.status(),
        house.app.put("/rules/films", days(3650)).await.status(),
        house.app.put("/rules/films", days(1)).await.status(),
    ];

    assert_eq!(
        answers.map(|status| status.as_u16()),
        [404, 400, 400, 204, 204]
    );
}

#[kroma::test]
async fn an_account_that_manages_nothing_reaches_none_of_it() {
    let house = House::new();
    let ben = house.app.clone().signed_in(User::fixture().named("ben"));

    let answers = [
        ben.get("/rules").await.status(),
        ben.get("/proposals").await.status(),
        ben.get("/bin").await.status(),
        ben.get("/removals").await.status(),
        ben.get("/keeps").await.status(),
        ben.post("/removals", json!({ "items": [ALIEN] }))
            .await
            .status(),
    ];

    assert!(answers
        .iter()
        .all(|status| *status == StatusCode::FORBIDDEN));
}
