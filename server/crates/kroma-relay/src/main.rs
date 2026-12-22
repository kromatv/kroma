#[cfg(target_os = "linux")]
mod start;

#[cfg(target_os = "linux")]
fn main() -> anyhow::Result<()> {
    start::start()
}

#[cfg(not(target_os = "linux"))]
fn main() {
    eprintln!("the relay moves bytes with splice(2), so it runs on Linux only");
    std::process::exit(1);
}
