//! What a player is given of a film, held against the film itself by ffmpeg.

use crate::support::{
    PICTURE, Packet, SOUND, coded_as, film, is_the_same, packets, showing, written,
};
use kv1::{Film, Form, Levels, Making, Showing, Unread, Wanted};

fn after(packets: Vec<Packet>, secs: f64) -> Vec<Packet> {
    packets
        .into_iter()
        .filter(|(time, _)| *time >= secs)
        .collect()
}

fn moved(packets: Vec<Packet>, by: f64) -> Vec<Packet> {
    let moved = packets.into_iter();
    moved.map(|(time, hash)| (time + by, hash)).collect()
}

#[test]
fn a_matroska_film_is_given_whole_and_in_its_order() {
    for coded in ["ac3", "flac", "libopus"] {
        let made = film("film.mkv", &["-c:a", coded]);

        let given = written(&made, &showing(&made, (Wanted::Kept, 0.0)));

        is_the_same(&packets(&given, PICTURE), &packets(&made.at, PICTURE));
        is_the_same(&packets(&given, SOUND), &packets(&made.at, SOUND));
    }
}

#[test]
fn an_mp4_film_is_given_whole_and_in_its_order() {
    for coded in ["eac3", "flac", "libopus"] {
        let made = film("film.mp4", &["-c:a", coded]);

        let given = written(&made, &showing(&made, (Wanted::Kept, 0.0)));

        is_the_same(&packets(&given, PICTURE), &packets(&made.at, PICTURE));
        is_the_same(&packets(&given, SOUND), &packets(&made.at, SOUND));
    }
}

#[test]
fn a_film_taken_up_midway_begins_with_the_last_picture_it_can() {
    let made = film("film.mkv", &["-c:a", "eac3"]);

    let showing = showing(&made, (Wanted::Kept, 6.0));

    assert_eq!(showing.start(), 4.8);
    let given = packets(&written(&made, &showing), PICTURE);
    let given = moved(given, showing.clock());
    is_the_same(&given, &after(packets(&made.at, PICTURE), 4.79));
}

#[test]
fn a_film_taken_up_midway_has_a_clock_of_its_own() {
    const A_FEW_PICTURES: f64 = 0.17;
    for name in ["film.mkv", "film.mp4"] {
        let made = film(name, &["-ac", "6", "-c:a", "eac3"]);
        let made_in = [Form::Stereo, Form::Cinema, Form::Room].map(Wanted::from);
        for wanted in [Wanted::Kept].into_iter().chain(made_in) {
            let showing = showing(&made, (wanted, 6.0));

            let given = written(&made, &showing);

            let (seen, heard) = (packets(&given, PICTURE), packets(&given, SOUND));
            assert!(
                (0.0..A_FEW_PICTURES).contains(&seen[0].0),
                "{name} {wanted:?} {seen:?}"
            );
            assert!(
                (0.0..A_FEW_PICTURES).contains(&heard[0].0),
                "{name} {wanted:?} {heard:?}"
            );
            assert!(
                (showing.clock() + seen[0].0 - 4.8).abs() < 1e-3,
                "{name} {wanted:?}"
            );
        }
    }
}

#[test]
fn sound_kept_from_the_middle_of_a_film_is_heard_when_it_was() {
    const MADE: [(&str, &str); 4] = [
        ("film.mkv", "ac3"),
        ("film.mp4", "ac3"),
        ("film.mkv", "aac"),
        ("film.mkv", "libopus"),
    ];
    for (name, coded) in MADE {
        let made = film(name, &["-c:a", coded]);
        let showing = showing(&made, (Wanted::Kept, 6.0));

        let given = moved(packets(&written(&made, &showing), SOUND), showing.clock());

        let first = given[0].0 - 0.016;
        is_the_same(&given, &after(packets(&made.at, SOUND), first));
    }
}

#[test]
fn a_film_without_pictures_shown_out_of_turn_is_taken_up_with_all_of_its_sound() {
    let made = film("film.mkv", &["-bf", "0", "-c:a", "eac3"]);
    let showing = showing(&made, (Wanted::Kept, 6.0));

    let given = moved(packets(&written(&made, &showing), SOUND), showing.clock());

    let first = given[0].0 - 0.016;
    is_the_same(&given, &after(packets(&made.at, SOUND), first));
    assert!(showing.clock() <= showing.start());
}

#[test]
fn a_film_from_its_start_is_on_its_own_clock() {
    let made = film("film.mkv", &["-c:a", "eac3"]);

    let clocks = [0.0, 0.4].map(|secs| showing(&made, (Wanted::Kept, secs)).clock());

    assert_eq!(clocks, [0.0, 0.0]);
}

#[test]
fn sound_made_into_aac_lasts_as_long_as_the_film() {
    const READ: [&[&str]; 5] = [
        &["-ac", "6", "-c:a", "ac3"],
        &["-ac", "6", "-c:a", "dca", "-strict", "-2"],
        &["-ac", "6", "-c:a", "flac"],
        &["-ac", "6", "-c:a", "libopus"],
        &["-ac", "2", "-c:a", "truehd", "-strict", "-2"],
    ];
    for coded in READ {
        let made = film("film.mkv", coded);

        let given = packets(
            &written(&made, &showing(&made, (Form::Stereo.into(), 0.0))),
            SOUND,
        );

        let apart: Vec<f64> = given.windows(2).map(|two| two[1].0 - two[0].0).collect();
        assert!(
            apart
                .iter()
                .all(|apart| (apart - 1024.0 / 48_000.0).abs() < 1e-5),
            "{apart:?}"
        );
        let last = given.last().expect("some sound").0;
        assert!((last - 12.0).abs() < 0.06, "{coded:?} {last}");
    }
}

#[test]
fn sound_made_for_six_speakers_lasts_as_long_as_the_film() {
    const READ: [&[&str]; 4] = [
        &["-ac", "6", "-c:a", "eac3"],
        &["-ac", "6", "-c:a", "dca", "-strict", "-2"],
        &["-ac", "6", "-c:a", "flac"],
        &["-ac", "6", "-c:a", "libopus"],
    ];
    for coded in READ {
        let made = film("film.mkv", coded);

        for (form, coded_as_it, step) in [
            (Form::Cinema, "ac3,48000,6", 1536.0 / 48_000.0),
            (Form::Room, "aac,48000,6", 1024.0 / 48_000.0),
        ] {
            let at = written(&made, &showing(&made, (form.into(), 0.0)));

            assert_eq!(coded_as(&at, SOUND), coded_as_it, "{coded:?}");
            let given = packets(&at, SOUND);
            let mut steps = given.windows(2).map(|two| two[1].0 - two[0].0);
            assert!(steps.all(|lasting| (lasting - step).abs() < 1e-5));
            let last = given.last().expect("some sound").0;
            assert!((last - 12.0).abs() < 0.08, "{coded:?} {last}");
        }
    }
}

#[test]
fn sound_at_a_rate_no_home_cinema_is_given_is_made_stereo() {
    let made = film("film.mkv", &["-ac", "6", "-ar", "44100", "-c:a", "flac"]);

    let at = written(&made, &showing(&made, (Form::Cinema.into(), 0.0)));

    assert_eq!(coded_as(&at, SOUND), "aac,44100,2");
}

#[test]
fn a_piece_is_the_same_whichever_was_asked_for_before() {
    let made = film("film.mkv", &["-c:a", "eac3"]);
    let (one, other) = (
        showing(&made, (Wanted::Kept, 0.0)),
        showing(&made, (Wanted::Kept, 0.0)),
    );
    let in_order: Vec<_> = (0..one.len())
        .map(|index| one.piece(index).expect("read"))
        .collect();

    for index in (0..other.len()).rev() {
        assert_eq!(
            other.piece(index).expect("read"),
            in_order[index],
            "{index}"
        );
    }
}

#[test]
fn sound_no_player_is_given_as_it_is_is_told_so() {
    let made = film("film.mkv", &["-ac", "2", "-c:a", "truehd", "-strict", "-2"]);

    let opened = Film::open(&made.at, &[(0, Wanted::Kept)]);

    assert!(matches!(opened, Err(Unread::Unknown(_))));
}

#[test]
fn sound_that_is_held_down_is_other_sound_as_long() {
    const LEVELS: Levels = Levels {
        before: 1.0,
        threshold: 0.05,
        ratio: 6.0,
        attack: 10.0,
        release: 250.0,
        knee: 2.8,
        gain: 2.0,
    };
    let made = film("film.mkv", &["-c:a", "eac3"]);
    let sound = |wanted| packets(&written(&made, &showing(&made, (wanted, 0.0))), SOUND);

    let plain = Making::from(Form::Stereo);
    let held = Making {
        levels: Some(LEVELS),
        ..plain
    };

    let (plain, held) = (sound(Wanted::Made(plain)), sound(Wanted::Made(held)));

    let times = |packets: &[Packet]| packets.iter().map(|(time, _)| *time).collect::<Vec<_>>();
    assert_eq!(times(&held), times(&plain));
    assert!(
        held.iter()
            .zip(&plain)
            .any(|(held, plain)| held.1 != plain.1)
    );
}

#[test]
fn a_film_whose_clock_starts_late_is_given_from_its_start() {
    let made = film("film.mkv", &["-c:a", "eac3", "-output_ts_offset", "8.7"]);

    let given = packets(
        &written(&made, &showing(&made, (Wanted::Kept, 0.0))),
        PICTURE,
    );

    let begins = packets(&made.at, SOUND)[0].0;
    let film = packets(&made.at, PICTURE);
    let film: Vec<Packet> = film
        .into_iter()
        .map(|(time, hash)| (time - begins, hash))
        .collect();
    is_the_same(&given, &film);
}

#[test]
fn sound_nothing_here_knows_is_told_so() {
    let made = film("film.mkv", &["-c:a", "libmp3lame"]);

    let opened = Film::open(&made.at, &[(0, Wanted::Kept)]);

    assert!(matches!(opened, Err(Unread::Unknown(_))));
}

#[test]
fn a_track_the_film_does_not_have_is_told_so() {
    let made = film("film.mkv", &["-c:a", "ac3"]);

    assert!(matches!(
        Film::open(&made.at, &[(1, Wanted::Kept)]),
        Err(Unread::Unknown(_))
    ));
}

#[test]
fn a_player_may_begin_at_any_piece_where_no_picture_leans_on_one_before_the_key() {
    let closed = film("closed.mkv", &["-c:a", "eac3"]);
    let open = film("open.mkv", &["-c:a", "eac3", "-x264-params", "open-gop=1"]);

    let from = (Wanted::Kept, 0.0);
    let (closed, open) = (showing(&closed, from), showing(&open, from));

    let told = [&closed, &closed, &open, &open].map(|film| film.starts_anywhere().expect("read"));
    assert_eq!(told, [true, true, false, false]);
}

#[test]
fn a_showing_says_how_long_each_of_its_pieces_lasts() {
    let made = film("film.mkv", &["-c:a", "aac"]);

    let showing = showing(&made, (Wanted::Kept, 0.0));

    let lasting: Vec<f64> = showing.lasting().collect();
    assert!(!showing.is_empty());
    assert_eq!(lasting.len(), showing.len());
    assert!(
        (lasting.iter().sum::<f64>() - 12.0).abs() < 0.1,
        "{lasting:?}"
    );
}

#[test]
fn a_playlist_names_each_piece_and_how_long_it_lasts() {
    let lasting = [2.4, 1.0];

    let playlist = Showing::playlist("init.mp4", lasting.into_iter(), |index| {
        format!("{index}.m4s")
    });

    let lines: Vec<&str> = playlist.lines().collect();
    assert!(lines.contains(&"#EXT-X-TARGETDURATION:3"));
    assert!(lines.contains(&"#EXT-X-MAP:URI=\"init.mp4\""));
    assert!(playlist.ends_with("#EXTINF:2.400000,\n0.m4s\n#EXTINF:1.000000,\n1.m4s\n"));
}

#[test]
fn the_pictures_of_a_piece_come_without_its_sound() {
    let made = film("film.mkv", &["-c:a", "aac"]);
    let showing = showing(&made, (Wanted::Kept, 0.0));

    let pictures = showing
        .pictures(0)
        .expect("read the film")
        .expect("a first piece");

    let alone = made.dir.path().join("alone.mp4");
    std::fs::write(&alone, [showing.init(), pictures].concat()).expect("write the piece");
    assert!(!packets(&alone, PICTURE).is_empty());
    assert!(packets(&alone, "a:0").is_empty());
}

#[test]
fn there_is_nothing_past_the_last_piece() {
    let made = film("film.mkv", &["-c:a", "aac"]);
    let showing = showing(&made, (Wanted::Kept, 0.0));

    let past = showing.len();

    assert!(showing.piece(past).expect("read the film").is_none());
    assert!(showing.pictures(past).expect("read the film").is_none());
    assert!(!showing.leans_back(past).expect("read the film"));
}

#[test]
fn no_piece_of_a_film_cut_at_its_keys_leans_back() {
    let made = film("film.mkv", &["-c:a", "aac"]);
    let showing = showing(&made, (Wanted::Kept, 0.0));

    let leaning = (0..showing.len()).filter(|index| showing.leans_back(*index).expect("read it"));

    assert_eq!(leaning.count(), 0);
}

#[test]
fn a_film_that_can_only_be_begun_at_its_start_is_left_to_others() {
    let slow = [
        "-vf",
        "setpts=4*PTS",
        "-g",
        "9999",
        "-sc_threshold",
        "0",
        "-c:a",
        "aac",
    ];
    let made = film("film.mkv", &slow);

    let refused = Film::open(&made.at, &[(0, Wanted::Kept)])
        .err()
        .expect("no index to go by");

    assert_eq!(
        refused.to_string(),
        "a film with no index of all of it is not repackaged here"
    );
}

#[test]
fn a_piece_asked_for_again_is_heard_when_it_was() {
    let made = film("film.mkv", &["-c:a", "eac3"]);
    let showing = showing(&made, (Form::Stereo.into(), 0.0));

    let once = packets(&written(&made, &showing), SOUND);
    let piece = |index| showing.piece(index).expect("read").expect("a piece");
    let mut again: Vec<Vec<u8>> = (0..showing.len()).rev().map(piece).collect();
    again.push(showing.init());
    again.reverse();
    let at = made.dir.path().join("again.mp4");
    std::fs::write(&at, again.concat()).expect("write the pieces");
    let again = packets(&at, SOUND);

    let times = |packets: &[Packet]| packets.iter().map(|(time, _)| *time).collect::<Vec<_>>();
    assert!(!once.is_empty());
    assert_eq!(times(&again), times(&once));
}
