use std::cell::RefCell;
use std::path::Path;
use std::time::Duration;

use kroma_module_host::media::{Pcm, SampleFormat};
use kroma_module_host::outside::{CommandSpec, DecodeSpec, LanReply, LanService, Outside, connect};
use kroma_module_host::{files, lan, media, process};

const REFUSED: &str = "the manifest does not declare it";

thread_local! {
    static ASKED: RefCell<Vec<String>> = const { RefCell::new(Vec::new()) };
}

struct Host;

impl Host {
    fn note(&self, asked: impl Into<String>) {
        ASKED.with_borrow_mut(|all| all.push(asked.into()));
    }
}

fn asked() -> Vec<String> {
    ASKED.take()
}

impl Outside for Host {
    fn ensure_program(&self, program: &str) -> Result<(), String> {
        self.note(format!("ensure {program}"));
        Err(REFUSED.to_string())
    }

    fn spawn_program(&self, command: CommandSpec) -> Result<u64, String> {
        self.note(format!("spawn {}", command.program));
        Ok(7)
    }

    fn wait_program(&self, child: u64, timeout: Duration) -> Result<Option<i32>, String> {
        self.note(format!("wait {child} for {timeout:?}"));
        Ok(None)
    }

    fn read_program(&self, child: u64, stderr: bool, max_bytes: u32) -> Result<Vec<u8>, String> {
        self.note(format!("read {child} stderr={stderr} up to {max_bytes}"));
        Err(REFUSED.to_string())
    }

    fn kill_program(&self, child: u64, force: bool) -> Result<(), String> {
        self.note(format!("kill {child} force={force}"));
        Err(REFUSED.to_string())
    }

    fn announce(&self, service: LanService) -> Result<u64, String> {
        self.note(format!("announce {}", service.name));
        Ok(3)
    }

    fn withdraw(&self, announcement: u64) {
        self.note(format!("withdraw {announcement}"));
    }

    fn search(&self, target: &str, wait: Duration) -> Result<Vec<LanReply>, String> {
        self.note(format!("search {target} for {wait:?}"));
        Ok(Vec::new())
    }

    fn addresses(&self) -> Vec<String> {
        vec!["192.168.1.20".to_string()]
    }

    fn canonical(&self, path: &str) -> Option<String> {
        self.note(format!("canonical {path}"));
        None
    }

    fn copy(&self, source: &str, destination: &str) -> Result<u64, String> {
        self.note(format!("copy {source} to {destination}"));
        Ok(1)
    }

    fn decode_audio(&self, spec: DecodeSpec) -> Result<u64, String> {
        self.note(format!(
            "decode {} track {} to {}",
            spec.source, spec.track, spec.destination
        ));
        Ok(2)
    }
}

#[test]
fn a_program_past_its_time_is_killed_by_the_host_that_started_it() {
    connect(&Host);

    let refused = process::Command::new("ffmpeg").output(Duration::from_secs(2));

    assert_eq!(refused.unwrap_err(), "ffmpeg ran past 2s");
    assert_eq!(
        asked(),
        ["spawn ffmpeg", "wait 7 for 2s", "kill 7 force=true"]
    );
}

#[test]
fn a_program_asked_to_stop_is_not_forced_to() {
    connect(&Host);
    let child = process::Command::new("ffmpeg").spawn().unwrap();

    child.terminate();

    assert_eq!(asked(), ["spawn ffmpeg", "kill 7 force=false"]);
}

#[test]
fn output_the_host_will_not_give_reads_as_none() {
    connect(&Host);
    let child = process::Command::new("ffmpeg").spawn().unwrap();

    let read = (child.read_stdout(10), child.read_stderr(20));

    assert_eq!(read, (Vec::new(), Vec::new()));
    assert_eq!(
        asked(),
        [
            "spawn ffmpeg",
            "read 7 stderr=false up to 10",
            "read 7 stderr=true up to 20",
        ]
    );
}

#[test]
fn a_program_the_manifest_does_not_declare_is_refused_in_the_hosts_words() {
    connect(&Host);

    let refused = process::ensure("curl");

    assert_eq!(refused.unwrap_err(), REFUSED);
    assert_eq!(asked(), ["ensure curl"]);
}

#[test]
fn the_local_network_is_the_hosts() {
    connect(&Host);
    let service = LanService {
        name: "kroma".to_string(),
        ..LanService::default()
    };

    let announced = lan::announce(service).unwrap();
    lan::withdraw(announced);
    let found = lan::search("upnp:rootdevice", Duration::from_secs(1)).unwrap();

    assert!(found.is_empty());
    assert_eq!(lan::addresses(), ["192.168.1.20"]);
    assert_eq!(
        asked(),
        [
            "announce kroma",
            "withdraw 3",
            "search upnp:rootdevice for 1s"
        ]
    );
}

#[test]
fn files_and_their_audio_are_worked_on_by_the_host() {
    connect(&Host);
    let speech = Pcm {
        sample_rate: 16_000,
        channels: 1,
        format: SampleFormat::F32le,
    };
    let (film, copy, samples) = (
        Path::new("/a.mkv"),
        Path::new("/b.mkv"),
        Path::new("/c.pcm"),
    );

    let resolved = files::canonical("/a.mkv");
    let copied = files::copy(film, copy);
    let decoded = media::decode_audio(film, 1, speech, samples);

    assert_eq!((resolved, copied, decoded), (None, Ok(1), Ok(2)));
    assert_eq!(
        asked(),
        [
            "canonical /a.mkv",
            "copy /a.mkv to /b.mkv",
            "decode /a.mkv track 1 to /c.pcm",
        ]
    );
}
