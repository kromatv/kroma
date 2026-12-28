mod calls;
mod commands;
mod invitations;
mod members;
mod seats;
mod stalls;
mod titles;

use super::Refused;

#[test]
fn a_refusal_says_why_in_words_of_its_own() {
    let said = [Refused::Gone, Refused::Uninvited, Refused::NotWatching, Refused::Full].map(|why| why.to_string());

    assert_eq!(
        said,
        ["the room is gone", "neither in the room nor invited to it", "not watching in the room", "the room is full"]
    );
}
