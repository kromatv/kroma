use super::{begin, first_named_in, ANSWERS, PICTURES};
use crate::services::remote_art::{kept_files, served, Art, PROVIDER};
use crate::test_support::recording_server::RecordingServer;

const KEY: &str = "0123456789abcdef0123456789abcdef";

fn signed(size: &str, file: &str) -> String {
    let path = served(KEY, &format!("{PROVIDER}{size}/{file}")).unwrap();
    format!(r#"{{"posterUrl":"{path}"}}"#)
}

fn named(answer: &str) -> Vec<String> {
    let arts = first_named_in(KEY, answer);
    arts.iter()
        .map(|art| format!("{}/{}", art.size, art.file))
        .collect()
}

fn provider() -> (RecordingServer, &'static str) {
    let server = RecordingServer::replying(200, "a picture");
    let base = format!("{}/t/p/", server.base());
    (server, base.leak())
}

#[test]
fn the_pictures_an_answer_names_come_in_its_order_each_once() {
    let answer = [
        signed("w342", "b.jpg"),
        signed("w500", "a.jpg"),
        signed("w342", "b.jpg"),
    ];

    assert_eq!(named(&answer.concat()), ["w342/b.jpg", "w500/a.jpg"]);
}

#[test]
fn a_list_is_read_with_one_wide_picture_whatever_it_names() {
    let answer = [
        signed("w780", "first.jpg"),
        signed("w501", "second.jpg"),
        signed("original", "third.jpg"),
        signed("h632", "tall.jpg"),
        signed("w342", "poster.jpg"),
        signed("w500", "season.jpg"),
    ];

    assert_eq!(
        named(&answer.concat()),
        ["w780/first.jpg", "w342/poster.jpg", "w500/season.jpg"]
    );
}

#[test]
fn a_long_list_is_read_no_further_than_a_page_shows() {
    let answer: String = (0..=PICTURES)
        .map(|n| signed("w342", &format!("p{n}.jpg")))
        .collect();

    let read = named(&answer);

    assert_eq!(read.len(), PICTURES);
    assert_eq!(read.last().unwrap(), &format!("w342/p{}.jpg", PICTURES - 1));
}

#[test]
fn a_path_this_server_did_not_sign_is_not_followed() {
    let forged = signed("w342", "a.jpg").replace("a.jpg", "b.jpg");
    let elsewhere = r#"{"posterUrl":"/api/images/feed.webp"}"#;
    let cut_short = "/api/images/tmdb/";

    assert!(named(&[&forged, elsewhere, cut_short].concat()).is_empty());
}

#[tokio::test]
async fn the_pictures_named_are_downloaded_behind_the_answer_unless_two_others_are() {
    let dir = kroma_testing::temp_dir("remote-art-ahead");
    let (server, base) = provider();
    let arts = [
        Art::parse("w342", "a.jpg").unwrap(),
        Art::parse("w342", "b.jpg").unwrap(),
    ];

    let others = ANSWERS.acquire_many(2).await.unwrap();
    let while_busy = begin(dir.path(), base, &arts);
    drop(others);
    let of_none = begin(dir.path(), base, &[]);
    begin(dir.path(), base, &arts).unwrap().await.unwrap();

    assert!(while_busy.is_none() && of_none.is_none());
    assert_eq!(kept_files(dir.path()).len(), 2);
    assert_eq!(server.requests().len(), 2);
    assert_eq!(ANSWERS.available_permits(), 2);
}
