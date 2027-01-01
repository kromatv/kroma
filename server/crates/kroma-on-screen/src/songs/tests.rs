use super::*;

const TWO_MINUTES: usize = 944;

fn sound(seed: u32, items: usize) -> Vec<u32> {
    let mut state = seed.wrapping_mul(0x9E37_79B9) | 1;
    let next = || {
        state ^= state << 13;
        state ^= state >> 17;
        state ^= state << 5;
        state
    };
    std::iter::repeat_with(next).take(items).collect()
}

fn blurred(items: &[u32], bits: u32) -> Vec<u32> {
    let wrong = (1_u32 << bits) - 1;
    let noise = sound(99, items.len());
    items.iter().zip(noise).map(|(item, noise)| item ^ wrong.rotate_left(noise & 31)).collect()
}

fn film(parts: &[&[u32]]) -> Vec<u32> {
    parts.concat()
}

fn song(played: &[u32]) -> Song {
    lasting(played, played.len())
}

fn lasting(played: &[u32], items: usize) -> Song {
    Song {
        items: played.iter().step_by(EVERY).copied().collect(),
        length_ms: ms(items),
    }
}

fn ms(items: usize) -> u64 {
    (items as f64 * ITEM_MS).round() as u64
}

fn found(film: &[u32], songs: &[Song]) -> Vec<Found> {
    let mut listening = Listening::to(film);
    for (number, song) in songs.iter().enumerate() {
        listening.look_for(number, song);
    }
    listening.found()
}

fn at(number: usize, items: Range<usize>) -> Found {
    Found {
        number,
        at: Span {
            from_ms: ms(items.start),
            to_ms: ms(items.end),
        },
    }
}

#[test]
fn a_song_is_found_from_where_the_film_begins_it_to_where_it_ends_it() {
    let played = sound(1, TWO_MINUTES);
    let film = film(&[&sound(2, 800), &played[..480], &sound(3, 800)]);

    let heard = found(&film, &[song(&played)]);

    assert_eq!(heard, vec![at(0, 800..1280)]);
}

#[test]
fn a_song_the_film_joins_halfway_is_found_too() {
    let played = sound(1, TWO_MINUTES);
    let film = film(&[&played[333..653], &sound(2, 400)]);

    let heard = found(&film, &[song(&played)]);

    assert_eq!(heard.len(), 1);
    assert!(heard[0].at.from_ms < 2_000, "{heard:?}");
    assert_eq!(heard[0].at.to_ms, ms(320));
}

#[test]
fn a_song_under_a_third_of_noise_is_still_found() {
    let played = sound(1, TWO_MINUTES);
    let film = film(&[&sound(2, 800), &blurred(&played[..480], 7), &sound(3, 800)]);

    let heard = found(&film, &[song(&played)]);

    assert_eq!(heard.len(), 1);
    assert!(heard[0].at.from_ms.abs_diff(ms(800)) < 3_000, "{heard:?}");
    assert!(heard[0].at.to_ms.abs_diff(ms(1280)) < 3_000, "{heard:?}");
}

#[test]
fn a_song_the_film_never_plays_is_not_found() {
    let film = sound(2, 8_000);

    let heard = found(&film, &[song(&sound(1, TWO_MINUTES))]);

    assert_eq!(heard, vec![]);
}

#[test]
fn a_few_seconds_alike_are_not_a_song() {
    let played = sound(1, TWO_MINUTES);
    let film = film(&[&sound(2, 800), &played[..48], &sound(3, 800)]);

    let heard = found(&film, &[song(&played)]);

    assert_eq!(heard, vec![]);
}

#[test]
fn a_rough_likeness_is_a_song_only_when_it_lasts() {
    let played = sound(1, TWO_MINUTES);
    let rough = blurred(&played, 8);
    let brief = film(&[&sound(2, 800), &rough[..80], &sound(3, 800)]);
    let long = film(&[&sound(2, 800), &rough[..240], &sound(3, 800)]);

    let heard = [brief, long].map(|film| found(&film, &[song(&played)]).len());

    assert_eq!(heard, [0, 1]);
}

#[test]
fn a_brief_passage_heard_clearly_is_a_song() {
    let played = sound(1, TWO_MINUTES);
    let film = film(&[&sound(2, 800), &played[..80], &sound(3, 800)]);

    let heard = found(&film, &[song(&played)]);

    assert_eq!(heard, vec![at(0, 800..880)]);
}

#[test]
fn silence_is_in_no_song() {
    let silent = vec![627_964_279; TWO_MINUTES];
    let film = film(&[&sound(2, 800), &silent, &sound(3, 800)]);

    let heard = found(&film, &[song(&silent)]);

    assert_eq!(heard, vec![]);
}

#[test]
fn the_nearest_of_two_versions_of_a_song_is_the_one() {
    let played = sound(1, TWO_MINUTES);
    let other_version = blurred(&played, 4);
    let film = film(&[&sound(2, 800), &played[..480], &sound(3, 800)]);

    let heard = found(&film, &[song(&other_version), song(&played)]);

    assert_eq!(heard, vec![at(1, 800..1280)]);
}

#[test]
fn a_song_covered_for_a_moment_is_one_song() {
    let played = sound(1, TWO_MINUTES);
    let covered = [&played[..320], &sound(4, 64), &played[384..704]].concat();
    let film = film(&[&sound(2, 800), &covered, &sound(3, 800)]);

    let heard = found(&film, &[song(&played)]);

    assert_eq!(heard, vec![at(0, 800..1504)]);
}

#[test]
fn a_song_that_comes_back_much_later_is_there_twice() {
    let played = sound(1, TWO_MINUTES);
    let film = film(&[&played[..320], &sound(2, 1600), &played[..320]]);

    let heard = found(&film, &[song(&played)]);

    assert_eq!(heard, vec![at(0, 0..320), at(0, 1920..2240)]);
}

#[test]
fn a_song_known_by_its_beginning_goes_on_for_half_a_minute_at_most() {
    let beginning = sound(1, TWO_MINUTES);
    let film = film(&[&beginning, &sound(2, 2400)]);

    let long = found(&film, &[lasting(&beginning, TWO_MINUTES + 1600)]);
    let short = found(&film, &[lasting(&beginning, TWO_MINUTES + 80)]);

    assert_eq!(long, vec![at(0, 0..TWO_MINUTES + 240)]);
    assert_eq!(short, vec![at(0, 0..TWO_MINUTES + 80)]);
}

#[test]
fn a_song_that_goes_on_gives_way_to_the_next_one() {
    let beginning = sound(1, TWO_MINUTES);
    let next = sound(5, TWO_MINUTES);
    let film = film(&[&beginning, &sound(2, 80), &next]);
    let goes_on = lasting(&beginning, TWO_MINUTES + 1600);

    let heard = found(&film, &[goes_on, song(&next)]);

    assert_eq!(
        heard,
        vec![
            at(0, 0..TWO_MINUTES + 80),
            at(1, TWO_MINUTES + 80..2 * TWO_MINUTES + 80)
        ]
    );
}

#[test]
fn a_film_with_no_sound_or_a_song_with_no_items_finds_nothing() {
    let played = sound(1, TWO_MINUTES);

    assert_eq!(found(&[], &[song(&played)]), vec![]);
    assert_eq!(found(&played, &[song(&[])]), vec![]);
    assert_eq!(found(&played[..40], &[song(&played)]), vec![]);
}
