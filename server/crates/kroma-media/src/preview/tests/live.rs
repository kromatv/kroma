use kroma_module_wire::AudioStream;

use super::*;

const ADDRESS: fn(&str) -> String = |name| format!("live/{name}?t=ticket");

fn track(index: u32, codec: &str) -> AudioStream {
    AudioStream {
        index,
        codec: codec.to_owned(),
        ..AudioStream::default()
    }
}

fn live(film: &Film, track: &AudioStream, moments: Option<Vec<f64>>) -> Live {
    let heard = Heard {
        track,
        speech: Some(-20.0),
    };
    Live::of(film, Some(heard), || moments).expect("a film read here")
}

fn watched(studio: &Studio, live: &Live) -> PathBuf {
    let count = live.playlist(ADDRESS).matches(".m4s").count();
    let names = std::iter::once("init.mp4".to_owned());
    let names = names.chain((0..count).map(|index| format!("{index}.m4s")));
    let files = names.map(|name| live.file(&name).unwrap().expect("a file it lists"));
    let at = studio.at("watched.mp4");
    std::fs::write(&at, files.collect::<Vec<_>>().concat()).unwrap();
    at
}

#[test]
fn a_film_is_previewed_as_it_is_with_some_seconds_round_each_moment() {
    let studio = Studio::new();
    let film = studio.film_heard(30);

    let live = live(&film, &track(1, "aac"), Some(vec![2.5, 15.0]));

    let playlist = live.playlist(ADDRESS);
    assert!(playlist.contains("#EXT-X-MAP:URI=\"live/init.mp4?t=ticket\""));
    assert!(playlist.ends_with("live/11.m4s?t=ticket\n#EXT-X-ENDLIST\n"), "{playlist}");
    let lasts: f64 = read(&watched(&studio, &live), "format=duration").parse().unwrap();
    assert!((lasts - 22.5).abs() < 0.2, "{lasts}");
}

#[test]
fn sound_few_players_have_is_made_into_stereo() {
    let studio = Studio::new();
    let heard = studio.film_heard(30);
    let input = studio.at("dolby.mkv");
    let mut args = input::file(&heard.input).map(|arg| arg.into_string().unwrap()).to_vec();
    args.extend(["-c:v", "copy", "-c:a", "ac3", "-ac", "6"].map(String::from));
    args.push(input.to_string_lossy().into_owned());
    ffmpeg(&args);
    let film = Film { input, ..heard };

    let live = live(&film, &track(0, "ac3"), None);

    let told = read(&watched(&studio, &live), "stream=codec_name,channels");
    assert_eq!(told, "h264\naac,2");
}

#[test]
fn a_film_with_no_sheet_is_previewed_all_the_same() {
    let studio = Studio::new();
    let film = studio.film_heard(30);

    let live = live(&film, &track(0, "aac"), None);

    assert!(live.playlist(ADDRESS).contains("live/0.m4s"));
}

#[test]
fn what_the_playlist_does_not_list_is_not_there() {
    let studio = Studio::new();
    let film = studio.film_heard(30);

    let live = live(&film, &track(0, "aac"), None);

    for name in ["99.m4s", "one.m4s", "0.mp4", "../film.mp4"] {
        assert!(live.file(name).unwrap().is_none(), "{name}");
    }
}

#[test]
fn a_film_that_can_be_begun_at_one_place_only_is_not_previewed() {
    let studio = Studio::new();
    let film = studio.film("testsrc=size=160x90:rate=12:duration=5", 5);

    let refused = Live::of(&film, None, || Some(vec![0.5, 1.0]));

    assert!(refused.is_err());
}
