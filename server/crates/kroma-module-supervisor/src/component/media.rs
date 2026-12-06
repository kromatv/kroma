//! The core's media tools, run on a module's behalf on the files it holds.

use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use kroma_media::audio::{self, Pcm, SampleFormat};
use kroma_wasm_host::{AudioDecode, Media, Preopen, SampleFormat as Asked};

use super::files::{is_within, write_whole};

const PRIVATE_TMP: &str = "/tmp";

pub(super) struct ModuleMedia {
    roots: Vec<Preopen>,
    scratch: PathBuf,
    stopping: AtomicBool,
}

fn scratch_beside_tmp(roots: &[Preopen]) -> PathBuf {
    roots
        .iter()
        .find(|root| root.guest == PRIVATE_TMP)
        .and_then(|root| root.host.parent())
        .map_or_else(std::env::temp_dir, Path::to_path_buf)
}

fn on_host(path: &str, roots: &[Preopen]) -> PathBuf {
    let path = Path::new(path);
    roots
        .iter()
        .filter_map(|root| Some((root, path.strip_prefix(&root.guest).ok()?)))
        .max_by_key(|(root, _)| root.guest.len())
        .map_or_else(|| path.to_path_buf(), |(root, rest)| root.host.join(rest))
}

fn pcm_of(request: &AudioDecode) -> Pcm {
    Pcm {
        sample_rate: request.sample_rate,
        channels: request.channels,
        format: match request.format {
            Asked::F32le => SampleFormat::F32le,
            Asked::S16le => SampleFormat::S16le,
        },
    }
}

impl ModuleMedia {
    pub(super) fn new(roots: Vec<Preopen>) -> Self {
        Self {
            scratch: scratch_beside_tmp(&roots),
            roots,
            stopping: AtomicBool::new(false),
        }
    }

    pub(super) fn stop(&self) {
        self.stopping.store(true, Ordering::Relaxed);
    }

    fn source(&self, asked: &str) -> Result<PathBuf, String> {
        let path = on_host(asked, &self.roots);
        if !is_within(&path, &self.roots, false) {
            return Err(format!("{asked} is not in a folder this module holds"));
        }
        let real = std::fs::canonicalize(&path).map_err(|error| format!("{asked}: {error}"))?;
        if !is_within(&real, &self.roots, false) {
            return Err(format!("{asked} is not in a folder this module holds"));
        }
        if is_within(&real, &self.roots, true) {
            return Err(format!(
                "{asked} is in a folder this module may write, and the host decodes only files it cannot change"
            ));
        }
        Ok(real)
    }

    fn destination(&self, asked: &str) -> Result<PathBuf, String> {
        let path = on_host(asked, &self.roots);
        if !is_within(&path, &self.roots, true) {
            return Err(format!("{asked} is not in a folder this module may write"));
        }
        Ok(path)
    }
}

impl Media for ModuleMedia {
    fn decode_audio(&self, request: AudioDecode) -> Result<u64, String> {
        let source = self.source(&request.source)?;
        let destination = self.destination(&request.destination)?;
        let landing = tempfile::Builder::new()
            .prefix("kroma-decode-")
            .tempdir_in(&self.scratch)
            .map_err(|error| format!("make room for the decoded track: {error}"))?;
        let decoded = landing.path().join("track.pcm");
        audio::decode(&source, request.track, pcm_of(&request), &decoded, &|| {
            self.stopping.load(Ordering::Relaxed)
        })?;
        let mut track =
            File::open(&decoded).map_err(|error| format!("the decoded track: {error}"))?;
        write_whole(&destination, &self.roots, &mut track)
            .map_err(|error| format!("{}: {error}", request.destination))
    }
}

#[cfg(test)]
mod tests {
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
        let media = ModuleMedia::new(vec![
            held(&tmp, "/tmp", true),
            held(&own, &own.to_string_lossy(), true),
            held(&library, &library.to_string_lossy(), false),
        ]);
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
}
