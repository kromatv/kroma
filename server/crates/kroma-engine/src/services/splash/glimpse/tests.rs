use super::*;
use crate::infra::image::test_support::{install_fake_tools, put_image};
use crate::model::SplashEntry;
use crate::test_support::test_state;

fn state_showing(backdrop: &str) -> SharedState {
    let state = test_state();
    let cover = SplashEntry {
        kind: "movie".to_string(),
        title: "Dune".to_string(),
        year: None,
        backdrop_url: backdrop.to_string(),
        rating: None,
        poster_url: None,
        trending: true,
    };
    state.home.world.hold_world(Vec::new(), vec![cover]);
    state
}

fn read(glimpse: &Glimpse) -> String {
    let copy = glimpse
        .picture
        .strip_prefix("data:image/webp;base64,")
        .unwrap();
    String::from_utf8(STANDARD.decode(copy).unwrap()).unwrap()
}

#[tokio::test]
async fn a_glimpse_is_the_picture_of_the_draw_cut_small() {
    install_fake_tools();
    let state = state_showing("/api/images/kroma-image-fake.webp");
    put_image(&state.config.data_dir, "kroma-image-fake.webp", "1280");

    let glimpse = glimpse_of(&state, 7).await.unwrap();

    assert_eq!(glimpse.draw, 7);
    assert!(read(&glimpse).contains("-resize 160 0"));
}

#[tokio::test]
async fn a_picture_the_provider_hosts_is_read_from_this_server() {
    install_fake_tools();
    let state = state_showing("https://image.tmdb.org/t/p/w780/aBc123.jpg");
    let kept = "tmdb/w780-aBc123.jpg";
    std::fs::create_dir_all(images_dir(&state.config.data_dir).join("tmdb")).unwrap();
    put_image(&state.config.data_dir, kept, "780");

    let path = first_picture(&state, 7).await.unwrap();

    assert_eq!(path, images_dir(&state.config.data_dir).join(kept));
}

#[tokio::test]
async fn a_draw_with_no_picture_leaves_the_glimpse_before_it() {
    let state = state_showing("https://elsewhere.example/cover.jpg");
    let held = Glimpse {
        draw: 3,
        picture: "data:,".to_string(),
    };
    state.glimpses.hold(held.clone());

    assert_eq!(glimpse_of(&state, 7).await, None);
    assert_eq!(at_hand(&state).as_deref(), Some(&held));
}

#[tokio::test]
async fn asking_makes_the_glimpse_of_the_next_page() {
    install_fake_tools();
    let state = state_showing("/api/images/kroma-image-fake.webp");
    put_image(&state.config.data_dir, "kroma-image-fake.webp", "1280");

    assert_eq!(at_hand(&state), None);

    let made = tokio::time::timeout(Duration::from_secs(10), async {
        loop {
            if let Some(glimpse) = at_hand(&state) {
                return glimpse;
            }
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    });
    assert!(made.await.is_ok());
}

#[test]
fn one_glimpse_is_begun_every_ten_seconds_at_most() {
    let glimpses = Glimpses::default();
    let start = Instant::now();

    let begun = [0, 1, 9, 10, 11, 20].map(|s| glimpses.begins(start + Duration::from_secs(s)));

    assert_eq!(begun, [true, false, false, true, false, true]);
}
