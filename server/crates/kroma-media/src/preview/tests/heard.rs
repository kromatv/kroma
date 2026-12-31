use super::*;

const SCENES: [Scene; 2] = [
    Scene {
        start: 2.0,
        lasts: 2.5,
    },
    Scene {
        start: 9.0,
        lasts: 3.5,
    },
];

fn made(studio: &Studio, film: &Film, tracks: &[u32]) -> (Vec<u8>, Vec<(u32, Vec<u8>)>) {
    let (desk, out) = (studio.desk(film), studio.at("out.mp4"));
    write(cut(&SCENES, Format::H264), &desk, &out).unwrap();
    let sounds = sounds(&SCENES, tracks, &desk).unwrap();
    let read = |file: &Path| std::fs::read(file).unwrap();
    (
        read(&out),
        sounds
            .iter()
            .map(|(track, file)| (*track, read(file)))
            .collect(),
    )
}

fn samples(studio: &Studio, file: &Path) -> Vec<i16> {
    let raw = studio.at("raw");
    let mut args = input::file(file)
        .map(|arg| arg.into_string().unwrap())
        .to_vec();
    args.extend(["-map", "0:a", "-ac", "1", "-ar", "48000", "-f", "s16le"].map(String::from));
    args.push(raw.to_string_lossy().into_owned());
    ffmpeg(&args);
    let bytes = std::fs::read(raw).unwrap();
    let samples = bytes.as_chunks().0.iter();
    samples.map(|two| i16::from_le_bytes(*two)).collect()
}

fn pitch(studio: &Studio, file: &Path) -> usize {
    samples(studio, file)[48_000..96_000]
        .windows(2)
        .filter(|two| two[0] < 0 && two[1] >= 0)
        .count()
}

#[test]
fn one_picture_plays_with_the_sound_of_either_track() {
    let studio = Studio::new();
    let film = studio.film_heard(30);
    let (picture, sounds) = made(&studio, &film, &[0, 1]);

    let heard = sounds.iter().map(|(_, sound)| {
        let file = studio.at("played.mp4");
        std::fs::write(&file, joined(&picture, sound).unwrap()).unwrap();
        let shape = read(&file, "stream=codec_name,channels,nb_frames:format=duration");
        assert_eq!(shape, "h264,72\naac,2,283\n6.000000");
        pitch(&studio, &file)
    });

    let heard: Vec<usize> = heard.collect();
    assert!((439..=441).contains(&heard[0]), "{heard:?}");
    assert!((879..=881).contains(&heard[1]), "{heard:?}");
}

#[test]
fn a_joined_preview_decodes_to_the_very_pictures_and_sound_it_was_made_of() {
    let studio = Studio::new();
    let film = studio.film_heard(30);
    let (picture, sounds) = made(&studio, &film, &[1]);
    let files = [
        ("picture", picture.clone()),
        ("sound", sounds[0].1.clone()),
        ("joined", joined(&picture, &sounds[0].1).unwrap()),
    ];

    let [seen, heard, joined] = files.map(|(name, bytes)| {
        let file = studio.at(name);
        std::fs::write(&file, bytes).unwrap();
        packets(&file)
    });

    let mut apart = [seen, heard].concat();
    apart.sort();
    assert_eq!(joined, apart);
}

fn packets(file: &Path) -> Vec<String> {
    let said = Command::new("ffprobe")
        .args(["-v", "error", "-show_data_hash", "md5"])
        .args(["-show_entries", "packet=codec_type,pts_time,size,data_hash"])
        .args(["-of", "csv=p=0"])
        .args(input::file(file))
        .output()
        .unwrap();
    let mut packets: Vec<String> = String::from_utf8(said.stdout)
        .unwrap()
        .lines()
        .map(str::to_owned)
        .collect();
    packets.sort();
    packets
}

#[test]
fn every_scene_comes_right_after_its_sound() {
    let studio = Studio::new();
    let film = studio.film_heard(30);
    let (picture, sounds) = made(&studio, &film, &[0]);
    let file = studio.at("played.mp4");
    std::fs::write(&file, joined(&picture, &sounds[0].1).unwrap()).unwrap();

    let said = Command::new("ffprobe")
        .args(["-v", "error", "-show_entries", "packet=codec_type,pos"])
        .args(["-of", "csv=p=0"])
        .args(input::file(&file))
        .output()
        .unwrap();

    let mut placed: Vec<(u64, String)> = String::from_utf8(said.stdout)
        .unwrap()
        .lines()
        .map(|line| {
            let (kind, at) = line.split_once(',').unwrap();
            (at.trim_end_matches(',').parse().unwrap(), kind.to_owned())
        })
        .collect();
    placed.sort();
    placed.dedup_by(|next, last| next.1 == last.1);
    let kinds: Vec<&str> = placed.iter().map(|(_, kind)| kind.as_str()).collect();
    assert_eq!(kinds, ["audio", "video", "audio", "video"]);
}

#[test]
fn a_track_that_cannot_be_read_leaves_the_others_theirs() {
    let studio = Studio::new();
    let film = studio.film_heard(30);

    let (_, sounds) = made(&studio, &film, &[1, 7]);

    let read: Vec<u32> = sounds.iter().map(|(track, _)| *track).collect();
    assert_eq!(read, [1]);
}

#[test]
fn a_film_with_no_sound_asks_for_none() {
    let studio = Studio::new();
    let film = a_film(None, 7200);

    let made = sounds(&SCENES, &[], &studio.desk(&film));

    assert_eq!(made, Ok(Vec::new()));
}

#[test]
fn sound_called_off_is_not_taken_for_one_that_cannot_be_read() {
    let studio = Studio::new();
    let film = studio.film_heard(30);
    let desk = Desk {
        stop: &|| true,
        ..studio.desk(&film)
    };

    assert_eq!(sounds(&SCENES, &[0, 1], &desk), Err(Broken::Cancelled));
}

#[test]
fn what_is_not_a_preview_is_joined_to_nothing() {
    let studio = Studio::new();
    let film = studio.film_heard(30);
    let (picture, sounds) = made(&studio, &film, &[0]);
    let cut_short = &picture[..picture.len() - 1];

    for (picture, sound) in [
        (&b"clip"[..], &sounds[0].1[..]),
        (&picture[..], &b""[..]),
        (cut_short, &sounds[0].1[..]),
    ] {
        assert_eq!(joined(picture, sound), None);
    }
}

#[test]
fn the_sound_of_a_scene_lingers_under_the_next_with_no_silence_between() {
    let studio = Studio::new();
    let film = studio.film_heard(30);
    let (_, sounds) = made(&studio, &film, &[0]);
    let file = studio.at("sound.m4a");
    std::fs::write(&file, &sounds[0].1).unwrap();

    let heard = samples(&studio, &file);

    let second = |at: f64| (at * 48_000.0) as usize;
    let loudest = |from: f64, until: f64| heard[second(from)..second(until)].iter().max().copied();
    let usual = loudest(1.0, 1.5).unwrap();
    let around = (0..60).map(|step| 2.3 + f64::from(step) * 0.02);
    let levels: Vec<i16> = around.filter_map(|at| loudest(at, at + 0.02)).collect();
    assert!(levels.iter().all(|level| *level > usual / 2), "{usual} {levels:?}");
}
