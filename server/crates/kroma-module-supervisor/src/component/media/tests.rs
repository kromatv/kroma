use std::sync::Arc;

use kroma_media::VideoEngine;

use super::*;

fn held(host: &Path, guest: &str, writable: bool) -> Preopen {
    Preopen {
        host: host.to_path_buf(),
        guest: guest.to_string(),
        writable,
    }
}

fn asked(source: &Path, destination: &str) -> AudioDecode {
    AudioDecode {
        source: source.to_string_lossy().into_owned(),
        track: 0,
        sample_rate: 16_000,
        channels: 1,
        format: Asked::F32le,
        destination: destination.to_string(),
    }
}

struct Folders {
    dir: kroma_testing::TempDir,
    library: PathBuf,
    own: PathBuf,
    tmp: PathBuf,
    media: ModuleMedia,
}

fn folders(tag: &str) -> Folders {
    let dir = kroma_testing::temp_dir(tag);
    let (library, own, tmp) = (
        dir.path().join("library"),
        dir.path().join("own"),
        dir.path().join("run-tmp"),
    );
    for folder in [&library, &own, &tmp] {
        std::fs::create_dir_all(folder).unwrap();
    }
    let roots = vec![
        held(&tmp, "/tmp", true),
        held(&own, &own.to_string_lossy(), true),
        held(&library, &library.to_string_lossy(), false),
    ];
    let media = ModuleMedia::new(roots, Arc::new(|| VideoEngine::Ffmpeg));
    Folders {
        dir,
        library,
        own,
        tmp,
        media,
    }
}

fn tone_in(folder: &Path) -> PathBuf {
    let clip = folder.join("tone.wav");
    let made = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(kroma_primitives::input::generated(
            "sine=frequency=440:duration=1:sample_rate=44100",
        ))
        .arg(&clip)
        .status()
        .expect("run ffmpeg");
    assert!(made.success());
    clip
}

#[test]
fn a_decoded_track_lands_whole_at_the_destination() {
    let at = folders("media-lands");
    let tone = tone_in(&at.library);

    let written = at.media.decode_audio(asked(&tone, "/tmp/out.pcm"));

    assert_eq!(written, Ok(64_000));
    assert_eq!(
        std::fs::metadata(at.tmp.join("out.pcm")).unwrap().len(),
        64_000
    );
    assert_eq!(std::fs::read_dir(&at.tmp).unwrap().count(), 1);
}

fn late_sound_in(folder: &Path) -> PathBuf {
    let film = folder.join("film.mkv");
    let made = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(kroma_primitives::input::generated(
            "testsrc=size=64x36:rate=25:duration=4",
        ))
        .args(["-itsoffset", "1"])
        .args(kroma_primitives::input::generated("sine=duration=2"))
        .args(["-c:v", "libx264", "-c:a", "ac3"])
        .arg(&film)
        .status();
    assert!(made.is_ok_and(|status| status.success()));
    film
}

#[test]
fn what_decodes_a_track_is_what_the_server_says_when_it_is_asked_for() {
    let mut at = folders("media-engine");
    let film = late_sound_in(&at.library);
    let is_ours = Arc::new(AtomicBool::new(false));
    let said = is_ours.clone();
    at.media.engine = Arc::new(move || match said.load(Ordering::Relaxed) {
        true => VideoEngine::Kv1,
        false => VideoEngine::Ffmpeg,
    });
    let seconds = |at: &Folders| {
        let bytes = at.media.decode_audio(asked(&film, "/tmp/out.pcm"));
        bytes.map(|bytes| (bytes as f64 / 64_000.0).round())
    };

    let by_ffmpeg = seconds(&at);
    is_ours.store(true, Ordering::Relaxed);
    let by_kv1 = seconds(&at);

    assert_eq!((by_ffmpeg, by_kv1), (Ok(2.0), Ok(3.0)));
}

#[test]
fn a_link_planted_where_ffmpeg_could_write_is_not_written_through() {
    let at = folders("media-planted");
    let tone = tone_in(&at.library);
    let victim = at.dir.path().join("victim");
    std::fs::write(&victim, "kept").unwrap();
    for seq in 0..256 {
        let name = format!("out.pcm.{}.{seq}.tmp.pcm", std::process::id());
        std::os::unix::fs::symlink("../victim", at.tmp.join(name)).unwrap();
    }

    let written = at.media.decode_audio(asked(&tone, "/tmp/out.pcm"));

    assert_eq!(written, Ok(64_000));
    assert_eq!(std::fs::read(&victim).unwrap(), b"kept");
}

#[test]
fn a_guest_path_under_tmp_lands_in_the_modules_own_scratch_folder() {
    let at = folders("media-tmp");

    let destination = at.media.destination("/tmp/pcm-1.f32le");

    assert_eq!(destination, Ok(at.tmp.join("pcm-1.f32le")));
}

#[test]
fn a_source_outside_every_folder_the_module_holds_is_refused() {
    let at = folders("media-outside");

    let refused = at
        .media
        .decode_audio(asked(Path::new("/etc/hosts"), "/tmp/pcm"));

    assert!(
        refused
            .unwrap_err()
            .contains("not in a folder this module holds")
    );
}

#[test]
fn a_source_the_module_may_write_is_refused_before_ffmpeg_reads_it() {
    let at = folders("media-writable");
    std::fs::write(at.own.join("crafted.wav"), b"RIFF").unwrap();

    let refused = at
        .media
        .decode_audio(asked(&at.own.join("crafted.wav"), "/tmp/pcm"));

    assert!(refused.unwrap_err().contains("may write"));
}

#[test]
fn a_link_out_of_a_writable_folder_into_the_library_reads_the_library_file() {
    let at = folders("media-link");
    std::fs::write(at.library.join("film.wav"), b"RIFF").unwrap();
    std::os::unix::fs::symlink(&at.library, at.own.join("lib")).unwrap();

    let source = at
        .media
        .source(&at.own.join("lib/film.wav").to_string_lossy());

    assert_eq!(
        source,
        Ok(std::fs::canonicalize(at.library.join("film.wav")).unwrap())
    );
}

#[test]
fn a_destination_outside_what_the_module_may_write_is_refused() {
    let at = folders("media-destination");
    std::fs::write(at.library.join("film.wav"), b"RIFF").unwrap();
    let into_the_library = at.library.join("pcm").to_string_lossy().into_owned();

    let refused = at
        .media
        .decode_audio(asked(&at.library.join("film.wav"), &into_the_library));

    assert!(
        refused
            .unwrap_err()
            .contains("not in a folder this module may write")
    );
    assert!(!at.library.join("pcm").exists());
}
