//! [`Outside`] as the machine itself, for a module's tests on a developer's
//! machine. A component never links this.

use std::collections::HashMap;
use std::io::{ErrorKind, Read};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use crate::outside::{CommandSpec, DecodeSpec, LanReply, LanService, Outside};

const POLL: Duration = Duration::from_millis(10);
const DRAIN_GRACE: Duration = Duration::from_millis(500);
const MAX_BUSY: u32 = 20;
const NO_SUCH_CHILD: &str = "no such child";
const NO_LOCAL_NETWORK: &str = "no local network in a test";

#[derive(Default)]
struct Captured {
    bytes: Mutex<Vec<u8>>,
    closed: AtomicBool,
}

struct Running {
    child: Child,
    stdout: Arc<Captured>,
    stderr: Arc<Captured>,
}

pub(crate) struct TheMachine;

pub(crate) static THE_MACHINE: TheMachine = TheMachine;

static CHILDREN: LazyLock<Mutex<HashMap<u64, Running>>> = LazyLock::new(|| Mutex::new(HashMap::new()));
static STARTED: AtomicU64 = AtomicU64::new(0);

fn children() -> MutexGuard<'static, HashMap<u64, Running>> {
    CHILDREN.lock().unwrap_or_else(PoisonError::into_inner)
}

fn collect(mut from: impl Read + Send + 'static) -> Arc<Captured> {
    let captured = Arc::new(Captured::default());
    let filling = Arc::clone(&captured);
    std::thread::spawn(move || {
        let mut chunk = [0_u8; 4096];
        while let Ok(read) = from.read(&mut chunk) {
            if read == 0 {
                break;
            }
            filling
                .bytes
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .extend_from_slice(&chunk[..read]);
        }
        filling.closed.store(true, Ordering::Release);
    });
    captured
}

// Bytes still in a pipe when the program exits are read before the exit is
// reported, unless something it left behind holds the pipe open.
fn drained(streams: &[Arc<Captured>]) {
    let deadline = Instant::now() + DRAIN_GRACE;
    while Instant::now() < deadline
        && !streams
            .iter()
            .all(|stream| stream.closed.load(Ordering::Acquire))
    {
        std::thread::sleep(POLL);
    }
}

fn command_of(spec: &CommandSpec) -> Command {
    let mut command = Command::new(&spec.program);
    command
        .args(&spec.args)
        .envs(spec.env.iter().map(|(name, value)| (name, value)))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if let Some(cwd) = &spec.cwd {
        command.current_dir(cwd);
    }
    command
}

fn started(command: &mut Command) -> std::io::Result<Child> {
    for _ in 0..MAX_BUSY {
        match command.spawn() {
            Err(error) if error.kind() == ErrorKind::ExecutableFileBusy => std::thread::sleep(POLL),
            spawned => return spawned,
        }
    }
    command.spawn()
}

fn exit_code_of(child: u64) -> Result<Option<i32>, String> {
    let mut children = children();
    let running = children.get_mut(&child).ok_or(NO_SUCH_CHILD)?;
    let Some(status) = running.child.try_wait().map_err(|error| error.to_string())? else {
        return Ok(None);
    };
    let streams = [Arc::clone(&running.stdout), Arc::clone(&running.stderr)];
    drop(children);
    drained(&streams);
    Ok(Some(status.code().unwrap_or(-1)))
}

impl Outside for TheMachine {
    fn ensure_program(&self, _program: &str) -> Result<(), String> {
        Ok(())
    }

    fn spawn_program(&self, spec: CommandSpec) -> Result<u64, String> {
        let mut child = started(&mut command_of(&spec))
            .map_err(|error| format!("spawn {}: {error}", spec.program))?;
        let stdout = child.stdout.take().map(collect).unwrap_or_default();
        let stderr = child.stderr.take().map(collect).unwrap_or_default();
        let id = STARTED.fetch_add(1, Ordering::Relaxed) + 1;
        children().insert(id, Running { child, stdout, stderr });
        Ok(id)
    }

    fn wait_program(&self, child: u64, timeout: Duration) -> Result<Option<i32>, String> {
        let waiting = Instant::now();
        loop {
            let ended = exit_code_of(child)?;
            if ended.is_some() || waiting.elapsed() >= timeout {
                return Ok(ended);
            }
            std::thread::sleep(POLL);
        }
    }

    fn read_program(&self, child: u64, stderr: bool, max_bytes: u32) -> Result<Vec<u8>, String> {
        let children = children();
        let running = children.get(&child).ok_or(NO_SUCH_CHILD)?;
        let buffer = if stderr { &running.stderr } else { &running.stdout };
        let mut held = buffer.bytes.lock().unwrap_or_else(PoisonError::into_inner);
        let taken = held.len().min(max_bytes as usize);
        Ok(held.drain(..taken).collect())
    }

    fn kill_program(&self, child: u64, _force: bool) -> Result<(), String> {
        let mut children = children();
        let running = children.get_mut(&child).ok_or(NO_SUCH_CHILD)?;
        running.child.kill().map_err(|error| error.to_string())
    }

    fn announce(&self, _service: LanService) -> Result<u64, String> {
        Err(NO_LOCAL_NETWORK.to_string())
    }

    fn withdraw(&self, _announcement: u64) {}

    fn search(&self, _target: &str, _wait: Duration) -> Result<Vec<LanReply>, String> {
        Err(NO_LOCAL_NETWORK.to_string())
    }

    fn addresses(&self) -> Vec<String> {
        Vec::new()
    }

    fn canonical(&self, path: &str) -> Option<String> {
        std::fs::canonicalize(path)
            .ok()
            .map(|path| path.to_string_lossy().into_owned())
    }

    fn copy(&self, source: &str, destination: &str) -> Result<u64, String> {
        std::fs::copy(source, destination).map_err(|error| error.to_string())
    }

    fn decode_audio(&self, spec: DecodeSpec) -> Result<u64, String> {
        let destination = std::path::Path::new(&spec.destination);
        let source = std::path::Path::new(&spec.source);
        let ran = Command::new("ffmpeg")
            .args(kroma_primitives::pcm::decode_args(source, spec.track, spec.pcm, destination))
            .stdin(Stdio::null())
            .output()
            .map_err(|error| format!("spawn ffmpeg: {error}"))?;
        if !ran.status.success() {
            let _ = std::fs::remove_file(destination);
            return Err(String::from_utf8_lossy(&ran.stderr).trim().to_string());
        }
        std::fs::metadata(destination)
            .map(|meta| meta.len())
            .map_err(|error| error.to_string())
    }
}
