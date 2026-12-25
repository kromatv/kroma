use std::process::Command;

/// Whether the program `pid` is paused where it is, as a stop signal leaves it.
pub fn is_paused(pid: u32) -> bool {
    let state = Command::new("ps")
        .args(["-o", "state=", "-p"])
        .arg(pid.to_string())
        .output()
        .expect("run ps");
    state.stdout.trim_ascii().starts_with(b"T")
}
