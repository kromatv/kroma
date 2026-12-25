use super::*;
use crate::test_support::test_state;

fn cover(title: &str, backdrop_url: &str) -> SplashEntry {
    SplashEntry {
        kind: "movie".to_string(),
        title: title.to_string(),
        year: None,
        backdrop_url: backdrop_url.to_string(),
        rating: None,
        poster_url: None,
        trending: true,
    }
}

#[test]
fn a_library_with_no_artwork_shows_what_the_world_watches() {
    let state = test_state();
    let world: Vec<_> = (0..50)
        .map(|n| cover(&format!("World {n}"), "/b"))
        .collect();
    state.home.world.hold_world(Vec::new(), world);

    let covers = covers(&state, "fr", 7).unwrap();

    assert_eq!(covers.len(), 40);
    assert_eq!(covers[0].title, "World 0");
}

#[test]
fn a_picture_is_read_from_this_server_or_from_the_provider_and_nowhere_else() {
    let kept = cover("Dune", "/api/images/feed.webp");
    let hosted = cover("Dune", "https://image.tmdb.org/t/p/w780/aBc123.jpg");
    let elsewhere = cover("Dune", "https://elsewhere.example/cover.jpg");

    assert_eq!(Picture::of(&kept), Some(Picture::Kept("feed.webp")));
    assert_eq!(
        Picture::of(&hosted),
        Art::parse("w780", "aBc123.jpg").map(Picture::Hosted)
    );
    assert_eq!(Picture::of(&elsewhere), None);
}
