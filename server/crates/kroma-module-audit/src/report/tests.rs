use serde_json::json;

use super::*;

fn asked(path: &str, writing: bool) -> Asked {
    Asked::File {
        path: path.into(),
        writing,
        granted: !writing,
    }
}

#[test]
fn a_report_lists_each_file_and_program_once_beside_what_was_declared() {
    let ffmpeg = Asked::Program {
        name: "ffmpeg".into(),
        granted: false,
    };
    let (programs, files) = Report::of_asked(vec![
        asked("/etc/hosts", true),
        asked("/films/a.mkv", false),
        asked("/films/a.mkv", false),
        asked("/films/b.mkv", false),
        ffmpeg,
    ]);
    let declared =
        json!({ "run": ["curl", "rqbit"], "fs": { "read": ["media"], "write": ["module"] } });

    let read = Report {
        id: "tv.example.guest".into(),
        version: "1.0.0".into(),
        declared: serde_json::from_value(declared).unwrap(),
        connections: Vec::new(),
        programs,
        files,
        calls: Vec::new(),
    }
    .render();

    for line in [
        "  run          curl, rqbit\n",
        "  fs.read      [\"media\"]\n",
        "  fs.write     [\"module\"]\n",
        "  NOT DECLARED  ffmpeg\n",
        "  NOT DECLARED  write  /etc/hosts\n  ok            read  /films/a.mkv\n  ok            read  /films/b.mkv\n\nDriven",
        "\n2 attempts outside the declaration.\n",
    ] {
        assert!(read.contains(line), "{line:?} is not in {read}");
    }
}
