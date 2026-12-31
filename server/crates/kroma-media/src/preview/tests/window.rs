use super::*;
use crate::preview::window::Window;

#[test]
fn a_film_whose_sound_cannot_be_read_is_only_looked_at() {
    let studio = Studio::new();
    let film = studio.film("testsrc=size=160x90:rate=12:duration=30", 30);
    let looked_at = Window::read(4.0, &studio.desk(&film)).unwrap();
    let not_heard = Film {
        sound: Some(0),
        ..film
    };

    let window = Window::read(4.0, &studio.desk(&not_heard)).unwrap();

    assert!(!window.pictures.is_empty());
    assert_eq!(window.pictures, looked_at.pictures);
}
