use axum::http::StatusCode;
use kroma_requests::testing::FakeTmdb;
use serde_json::json;

use crate::api::test_support::{
    TestApp, demo_item_id, demo_show_id, raw, seed_playable_item, test_app, test_app_with_tmdb,
    upload,
};
use crate::db;
use crate::db::art_beside::POSTER;
use crate::db::metadata_core::ITEM;

const PNG: &[u8] = b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR\x00\x00\x00\x02\x00\x00\x00\x03\x08\x02\x00\x00\x00\x36\x88\x49\xd6\x00\x00\x00\x10IDAT\x78\x9c\x63\xf8\xcf\xc0\x00\x44\x0c\x28\x14\x00\x44\xd0\x05\xfb\xa4\xcf\xde\x80\x00\x00\x00\x00IEND\xae\x42\x60\x82";

async fn fetched(t: &TestApp, uri: &str) -> (StatusCode, String) {
    let (status, headers, _) = raw(&t.app, "GET", uri, Some(&t.token), None, &[]).await;
    let header = |name: &str| headers.get(name).map(|v| v.to_str().unwrap().to_string());
    let shown = header("location").or_else(|| header("content-type"));
    (status, shown.unwrap_or_default())
}

fn chosen_poster(t: &TestApp, film: &str) -> String {
    let mut urls = db::art_chosen::chosen(&t.state.db, ITEM, film).expect("read the chosen art");
    urls.remove(POSTER).expect("a chosen poster")
}

#[tokio::test]
async fn a_poster_an_admin_uploads_is_the_one_a_film_never_matched_shows() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "Heat", b"film");

    let status = upload(
        &t.app,
        &format!("/api/art/item/{film}/poster"),
        &t.token,
        PNG.to_vec(),
    )
    .await;
    let url = chosen_poster(&t, &film);
    let poster = fetched(&t, &format!("/api/items/{film}/poster")).await;
    let picture = fetched(&t, &url).await;

    assert_eq!(status, StatusCode::OK);
    assert!(url.starts_with("/api/images/chosen-"));
    assert_eq!(poster, (StatusCode::FOUND, url));
    assert_eq!(picture, (StatusCode::OK, "image/webp".to_string()));
}

#[tokio::test]
async fn a_backdrop_an_admin_uploads_replaces_the_fetched_one_and_can_be_reset() {
    let t = test_app();
    let film = demo_item_id("Blade Runner 2049");
    let fetched_art = json!({
        "tmdbId": 1, "genres": [], "tmdbUrl": "",
        "backdropUrl": "/api/images/feedfeedfeedfeed.webp",
    });
    let meta = serde_json::from_value(fetched_art).expect("metadata literal");
    db::set_item_metadata(&t.state.db, &film, &meta).expect("set item metadata");
    let art = format!("/api/art/item/{film}/backdrop");

    upload(&t.app, &art, &t.token, PNG.to_vec()).await;
    let (_, chosen) = t.owner().get(&format!("/api/art/item/{film}")).await;
    let (_, shown) = t.owner().get(&format!("/api/items/{film}")).await;
    let (reset, _, _) = raw(&t.app, "DELETE", &art, Some(&t.token), None, &[]).await;
    let (_, after) = t.owner().get(&format!("/api/items/{film}")).await;

    assert_eq!(chosen["poster"], json!(null));
    assert_eq!(shown["metadata"]["backdropUrl"], chosen["backdrop"]);
    assert_eq!(reset, StatusCode::NO_CONTENT);
    assert_eq!(
        after["metadata"]["backdropUrl"],
        json!("/api/images/feedfeedfeedfeed.webp")
    );
}

#[tokio::test]
async fn a_logo_an_admin_uploads_replaces_the_fetched_one() {
    let t = test_app();
    let film = demo_item_id("Blade Runner 2049");
    let fetched_art = json!({
        "tmdbId": 1, "genres": [], "tmdbUrl": "",
        "logoUrl": "/api/images/feedfeedfeedfeed.webp",
    });
    let meta = serde_json::from_value(fetched_art).expect("metadata literal");
    db::set_item_metadata(&t.state.db, &film, &meta).expect("set item metadata");

    let status = upload(
        &t.app,
        &format!("/api/art/item/{film}/logo"),
        &t.token,
        PNG.to_vec(),
    )
    .await;

    let (_, chosen) = t.owner().get(&format!("/api/art/item/{film}")).await;
    let (_, shown) = t.owner().get(&format!("/api/items/{film}")).await;
    assert_eq!(status, StatusCode::OK);
    assert!(
        chosen["logo"]
            .as_str()
            .is_some_and(|url| url.starts_with("/api/images/chosen-"))
    );
    assert_eq!(shown["metadata"]["logoUrl"], chosen["logo"]);
}

#[tokio::test]
async fn the_picture_a_film_shows_is_told_apart_from_a_chosen_one() {
    let t = test_app();
    let film = demo_item_id("Blade Runner 2049");
    let fetched_art = json!({
        "tmdbId": 1, "genres": [], "tmdbUrl": "",
        "logoUrl": "/api/images/feedfeedfeedfeed.png",
    });
    let meta = serde_json::from_value(fetched_art).expect("metadata literal");
    db::set_item_metadata(&t.state.db, &film, &meta).expect("set item metadata");

    let (_, art) = t.owner().get(&format!("/api/art/item/{film}")).await;

    assert_eq!(art["logo"], json!(null));
    assert_eq!(
        art["shown"]["logo"],
        json!("/api/images/feedfeedfeedfeed.png")
    );
    assert_eq!(art["shown"]["still"], json!(null));
}

#[tokio::test]
async fn the_pictures_tmdb_has_for_a_film_are_offered_from_this_server() {
    let t = test_app_with_tmdb();
    let film = demo_item_id("Blade Runner 2049");
    let meta = serde_json::from_value(json!({ "tmdbId": 335984, "genres": [], "tmdbUrl": "" }))
        .expect("metadata literal");
    db::set_item_metadata(&t.state.db, &film, &meta).expect("set item metadata");
    let _tmdb = FakeTmdb::start_shared(|path| match path {
        "/movie/335984/images" => (
            200,
            json!({ "logos": [{ "file_path": "/l.png", "iso_639_1": "en", "width": 800, "height": 300 }] }),
        ),
        _ => (404, json!({})),
    });

    let (status, offered) = t.owner().get(&format!("/api/art/item/{film}/offers")).await;

    let logo = &offered["logo"][0];
    let preview = logo["previewUrl"].as_str().unwrap_or_default();
    assert_eq!(status, StatusCode::OK);
    assert_eq!(logo["file"], json!("l.png"));
    assert_eq!(logo["language"], json!("en"));
    assert_eq!(logo["width"], json!(800));
    assert_eq!(logo["current"], json!(false));
    assert!(preview.starts_with("/api/images/tmdb/"), "{preview}");
    assert!(preview.ends_with("/w300/l.png"), "{preview}");
    assert_eq!(offered["poster"], json!([]));
}

#[tokio::test]
async fn pictures_are_offered_only_to_whoever_manages_the_library_and_when_tmdb_answers() {
    let t = test_app_with_tmdb();
    let film = demo_item_id("Blade Runner 2049");
    let meta = serde_json::from_value(json!({ "tmdbId": 2, "genres": [], "tmdbUrl": "" }))
        .expect("metadata literal");
    db::set_item_metadata(&t.state.db, &film, &meta).expect("set item metadata");
    let _tmdb = FakeTmdb::start_shared(|_| (500, json!({})));
    let (_, member) = t.member("ana");
    let uri = format!("/api/art/item/{film}/offers");

    let (refused, _) = t.signed_in(&member).get(&uri).await;
    let (unanswered, _) = t.owner().get(&uri).await;

    assert_eq!(refused, StatusCode::FORBIDDEN);
    assert_eq!(unanswered, StatusCode::BAD_GATEWAY);
}

#[tokio::test]
async fn a_server_without_a_tmdb_key_offers_no_picture_and_a_name_that_is_none_is_refused() {
    let t = test_app();
    let film = demo_item_id("Blade Runner 2049");
    let art = format!("/api/art/item/{film}");

    let (status, offered) = t.owner().get(&format!("{art}/offers")).await;
    let (refused, _) = t
        .owner()
        .post(&format!("{art}/logo/offer"), json!({ "file": "../l.png" }))
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        offered,
        json!({ "poster": [], "backdrop": [], "logo": [], "still": [] })
    );
    assert_eq!(refused, StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn a_thumbnail_an_admin_uploads_shows_on_the_episode() {
    let t = test_app();
    let show = format!("/api/shows/{}", demo_show_id("The Office"));
    let (_, before) = t.owner().get(&show).await;
    let episode = before["seasons"][0]["episodes"][0]["id"]
        .as_str()
        .expect("an episode")
        .to_string();

    let status = upload(
        &t.app,
        &format!("/api/art/item/{episode}/still"),
        &t.token,
        PNG.to_vec(),
    )
    .await;

    let (_, chosen) = t.owner().get(&format!("/api/art/item/{episode}")).await;
    let (_, after) = t.owner().get(&show).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(chosen["backdrop"], json!(null));
    assert!(
        chosen["still"]
            .as_str()
            .is_some_and(|url| url.starts_with("/api/images/chosen-"))
    );
    assert_eq!(
        after["seasons"][0]["episodes"][0]["metadata"]["backdropUrl"],
        chosen["still"]
    );
}

async fn first_season(t: &TestApp) -> (String, String) {
    let id = demo_show_id("The Office");
    let show = format!("/api/shows/{id}");
    let (_, detail) = t.owner().get(&show).await;
    let number = detail["seasons"][0]["number"].as_u64().expect("a season");
    (show, format!("/api/art/season/{id}:{number}"))
}

#[tokio::test]
async fn a_season_poster_an_admin_uploads_shows_on_the_season() {
    let t = test_app();
    let (show, art) = first_season(&t).await;

    let status = upload(&t.app, &format!("{art}/poster"), &t.token, PNG.to_vec()).await;

    let (_, chosen) = t.owner().get(&art).await;
    let (_, after) = t.owner().get(&show).await;
    assert_eq!(status, StatusCode::OK);
    assert!(
        chosen["poster"]
            .as_str()
            .is_some_and(|url| url.starts_with("/api/images/chosen-"))
    );
    assert_eq!(after["seasons"][0]["posterUrl"], chosen["poster"]);
}

#[tokio::test]
async fn a_shows_banner_heads_every_season_that_has_none_of_its_own() {
    let t = test_app();
    let (show, season) = first_season(&t).await;
    let of_show = format!("/api/art/show/{}", demo_show_id("The Office"));

    let shows = upload(&t.app, &format!("{of_show}/banner"), &t.token, PNG.to_vec()).await;
    let (_, chosen) = t.owner().get(&of_show).await;
    let (_, inherited) = t.owner().get(&season).await;
    let (_, before) = t.owner().get(&show).await;
    let seasons = upload(&t.app, &format!("{season}/banner"), &t.token, PNG.to_vec()).await;
    let (_, own) = t.owner().get(&season).await;
    let (_, after) = t.owner().get(&show).await;

    assert_eq!((shows, seasons), (StatusCode::OK, StatusCode::OK));
    assert!(chosen["banner"].is_string());
    assert_eq!(chosen["shown"]["banner"], chosen["banner"]);
    assert_eq!(inherited["banner"], json!(null));
    assert_eq!(inherited["shown"]["banner"], chosen["banner"]);
    assert!(own["banner"].is_string());
    assert_eq!(before["seasons"][0]["bannerUrl"], chosen["banner"]);
    assert_eq!(after["seasons"][0]["bannerUrl"], own["banner"]);
    assert_eq!(after["bannerUrl"], chosen["banner"]);
}

#[tokio::test]
async fn a_season_takes_no_backdrop_and_only_with_an_episode_on_disk() {
    let t = test_app();
    let (_, art) = first_season(&t).await;
    let show = demo_show_id("The Office");

    let backdrop = upload(&t.app, &format!("{art}/backdrop"), &t.token, PNG.to_vec()).await;
    let away = upload(
        &t.app,
        &format!("/api/art/season/{show}:99/poster"),
        &t.token,
        PNG.to_vec(),
    )
    .await;
    let unnumbered = upload(
        &t.app,
        &format!("/api/art/season/{show}/poster"),
        &t.token,
        PNG.to_vec(),
    )
    .await;

    assert_eq!(backdrop, StatusCode::NOT_FOUND);
    assert_eq!(away, StatusCode::NOT_FOUND);
    assert_eq!(unnumbered, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_member_who_cannot_manage_the_library_cannot_choose_art() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "Heat", b"film");
    let (_, member) = t.member("ana");

    let status = upload(
        &t.app,
        &format!("/api/art/item/{film}/poster"),
        &member,
        PNG.to_vec(),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        db::art_chosen::chosen(&t.state.db, ITEM, &film).expect("read the chosen art"),
        Default::default()
    );
}

#[tokio::test]
async fn a_picture_for_no_known_title_or_role_is_not_found_nor_is_a_film_s_banner() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "Heat", b"film");

    let banner = upload(
        &t.app,
        &format!("/api/art/item/{film}/banner"),
        &t.token,
        PNG.to_vec(),
    )
    .await;
    let ghost = upload(&t.app, "/api/art/show/ghost/poster", &t.token, PNG.to_vec()).await;
    let person = upload(
        &t.app,
        &format!("/api/art/person/{film}/poster"),
        &t.token,
        PNG.to_vec(),
    )
    .await;

    assert_eq!(banner, StatusCode::NOT_FOUND);
    assert_eq!(ghost, StatusCode::NOT_FOUND);
    assert_eq!(person, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_file_that_is_not_a_picture_is_refused() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "Heat", b"film");
    let uri = format!("/api/art/item/{film}/poster");

    let unreadable = upload(&t.app, &uri, &t.token, b"not a picture".to_vec()).await;
    let empty = upload(&t.app, &uri, &t.token, Vec::new()).await;

    assert_eq!(unreadable, StatusCode::UNSUPPORTED_MEDIA_TYPE);
    assert_eq!(empty, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_link_to_the_servers_own_network_is_never_fetched() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "Heat", b"film");
    let uri = format!("/api/art/item/{film}/poster/link");

    let (local, said) = t
        .owner()
        .post(
            &uri,
            json!({ "url": "http://127.0.0.1:4040/api/images/x.png" }),
        )
        .await;
    let (garbled, _) = t.owner().post(&uri, json!({})).await;

    assert_eq!(local, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(
        said.to_string().contains("could not fetch an image"),
        "{said}"
    );
    assert!(garbled.is_client_error());
    assert_eq!(
        db::art_chosen::chosen(&t.state.db, ITEM, &film).expect("read the chosen art"),
        Default::default()
    );
}
