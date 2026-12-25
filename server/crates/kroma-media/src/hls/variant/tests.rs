use super::super::retime::testing::{full, mp4};
use super::*;

const HIGH: [u8; 5] = [1, 0x64, 0x00, 0x0b, 0xff];
const MAIN: [u8; 13] = [1, 1, 0x60, 0, 0, 0, 0x90, 0, 0, 0, 0, 0, 0x1e];

fn track(entry: &[u8]) -> Vec<u8> {
    let stsd = full(b"stsd", 0, &[&1u32.to_be_bytes(), entry].concat());
    let mdia = [b"stbl", b"minf", b"mdia"]
        .into_iter()
        .fold(stsd, |inner, kind| mp4(kind, &inner));
    mp4(b"trak", &mdia)
}

fn picture(kind: &[u8; 4], record: Vec<u8>) -> Vec<u8> {
    let mut header = vec![0; PICTURE_ENTRY];
    header[FRAME_SIZE..FRAME_SIZE + 4].copy_from_slice(&[0x07, 0x80, 0x03, 0x68]);
    track(&mp4(kind, &[header, record].concat()))
}

fn sound(kind: &[u8; 4], record: Vec<u8>) -> Vec<u8> {
    track(&mp4(kind, &[vec![0; SOUND_ENTRY], record].concat()))
}

fn esds(kind: u8, specific: &[u8]) -> Vec<u8> {
    let sized = |tag: u8, body: &[u8]| {
        let size = u8::try_from(body.len()).expect("a short descriptor");
        [&[tag, 0x80, 0x80, 0x80, size], body].concat()
    };
    let specific = sized(DECODER_SPECIFIC, specific);
    let decoder = sized(DECODER, &[&[kind], &[0; 12][..], &specific].concat());
    full(
        b"esds",
        0,
        &sized(STREAM, &[&[0, 2, 0], &decoder[..]].concat()),
    )
}

fn aac() -> Vec<u8> {
    sound(b"mp4a", esds(MPEG_4_AUDIO, &[0x12, 0x08]))
}

fn attributes(tracks: &[Vec<u8>]) -> Option<String> {
    let init = [
        mp4(b"ftyp", b"iso5\0\0\x02\0"),
        mp4(b"moov", &tracks.concat()),
    ]
    .concat();
    Variant::of(&init).map(|variant| variant.to_string())
}

fn named(track: Vec<u8>) -> String {
    let attributes = attributes(&[track]).expect("a known codec");
    let quoted = attributes.split('"').nth(1);
    quoted.expect("a list of codecs").to_string()
}

#[test]
fn a_film_is_named_by_its_codecs_and_the_size_of_its_picture() {
    let film = [picture(b"avc1", mp4(b"avcC", &HIGH)), aac()];

    let attributes = attributes(&film);

    assert_eq!(
        attributes.as_deref(),
        Some("CODECS=\"avc1.64000B,mp4a.40.2\",RESOLUTION=1920x872")
    );
}

#[test]
fn a_sound_alone_has_no_picture_size() {
    assert_eq!(
        attributes(&[aac()]).as_deref(),
        Some("CODECS=\"mp4a.40.2\"")
    );
}

#[test]
fn a_picture_in_hevc_is_named_with_its_profile_its_tier_and_its_level() {
    let hevc = |change: fn(&mut [u8; 13])| {
        let mut record = MAIN;
        change(&mut record);
        named(picture(b"hev1", mp4(b"hvcC", &record)))
    };

    let main = hevc(|_| ());
    let main_10 = hevc(|record| record[1..3].copy_from_slice(&[0x02, 0x20]));
    let high_tier = hevc(|record| record[1] = 0x21);
    let in_a_space = hevc(|record| record[1] = 0x41);
    let constrained = hevc(|record| record[8] = 0x0c);
    let unconstrained = hevc(|record| record[6] = 0);

    assert_eq!(main, "hev1.1.6.L30.90");
    assert_eq!(main_10, "hev1.2.4.L30.90");
    assert_eq!(high_tier, "hev1.1.6.H30.90");
    assert_eq!(in_a_space, "hev1.A1.6.L30.90");
    assert_eq!(constrained, "hev1.1.6.L30.90.0.C");
    assert_eq!(unconstrained, "hev1.1.6.L30");
}

#[test]
fn a_picture_keeps_the_name_its_track_gives_it() {
    let hvc1 = named(picture(b"hvc1", mp4(b"hvcC", &MAIN)));
    let avc3 = named(picture(b"avc3", mp4(b"avcC", &HIGH)));

    assert_eq!(
        (hvc1.as_str(), avc3.as_str()),
        ("hvc1.1.6.L30.90", "avc3.64000B")
    );
}

#[test]
fn a_picture_in_vp9_is_named_with_its_profile_its_level_and_its_depth() {
    let vp9 = |record: [u8; 3]| named(picture(b"vp09", full(b"vpcC", 1, &record)));

    assert_eq!(vp9([0, 10, 0x82]), "vp09.00.10.08");
    assert_eq!(vp9([2, 51, 0xa2]), "vp09.02.51.10");
}

#[test]
fn a_sound_is_named_by_what_it_is_coded_in() {
    let he_aac = named(sound(b"mp4a", esds(MPEG_4_AUDIO, &[0x2b, 0x92])));
    let xhe_aac = named(sound(b"mp4a", esds(MPEG_4_AUDIO, &[0xf9, 0x40])));
    let mp3 = named(sound(b"mp4a", esds(0x6b, &[])));
    let others = [b"ac-3", b"ec-3", b"Opus", b"fLaC"].map(|kind| named(sound(kind, vec![])));

    assert_eq!(he_aac, "mp4a.40.5");
    assert_eq!(xhe_aac, "mp4a.40.42");
    assert_eq!(mp3, "mp4a.6B");
    assert_eq!(others, ["ac-3", "ec-3", "opus", "flac"]);
}

#[test]
fn a_film_with_a_track_nothing_here_can_name_is_not_named_at_all() {
    let dolby_vision = picture(b"dvh1", mp4(b"hvcC", &MAIN));

    assert_eq!(attributes(&[dolby_vision, aac()]), None);
    assert_eq!(attributes(&[]), None);
}

#[test]
fn a_record_cut_short_is_not_named() {
    let short = [
        picture(b"avc1", mp4(b"avcC", &HIGH[..3])),
        picture(b"hev1", mp4(b"hvcC", &MAIN[..12])),
        picture(b"vp09", full(b"vpcC", 1, &[0, 10])),
        sound(b"mp4a", full(b"esds", 0, &[STREAM, 9, 0, 2, 0])),
        sound(
            b"mp4a",
            full(b"esds", 0, &[STREAM, 0x80, 0x80, 0x80, 0x80, 0]),
        ),
        picture(b"avc1", vec![]),
    ];

    for track in short {
        assert_eq!(attributes(&[track]), None);
    }
}
