//! The programs a component starts. It names them, and only names its manifest
//! declares. A pinned helper is fetched here, into a folder the module cannot
//! write, and hashed again before each start, so what runs is what the manifest
//! pinned.

mod capture;
mod command;
mod fetch;
mod instance_programs;
mod spawned;
mod stale;
mod stop;
#[cfg(test)]
mod tests;

use std::collections::{BTreeMap, HashMap, VecDeque};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use kroma_http::egress::Gateway;
use kroma_module_manifest::Helper;
use kroma_wasm_host::{Command as Asked, Output, Processes};

use crate::asked::Watch;

use capture::drained;
pub(in crate::component) use instance_programs::InstancePrograms;
use spawned::{Outcome, Spawned, State};

const POLL: Duration = Duration::from_millis(20);
const STOP_GRACE: Duration = Duration::from_secs(3);
const KEPT_ENDED: usize = 32;
const FORGOTTEN: &str = "this program has been forgotten";

pub(super) struct Programs {
    module: String,
    module_dir: PathBuf,
    helpers_dir: PathBuf,
    allowed: Vec<String>,
    helpers: BTreeMap<String, Helper>,
    gateway: Gateway,
    may_run: bool,
    watch: Watch,
    children: Mutex<HashMap<u64, Spawned>>,
    ended: Mutex<VecDeque<u64>>,
    next: AtomicU64,
    fetching: Mutex<()>,
}

fn signal(pid: u32, signal: libc::c_int) {
    let Ok(pid) = libc::pid_t::try_from(pid) else {
        return;
    };
    // SAFETY: kill takes no pointers, and a pid that has gone is reported, not undefined.
    let _ = unsafe { libc::kill(pid, signal) };
}

impl Programs {
    #[allow(clippy::too_many_arguments)]
    pub(in crate::component) fn new(
        module: &str,
        module_dir: PathBuf,
        helpers_dir: PathBuf,
        allowed: Vec<String>,
        helpers: BTreeMap<String, Helper>,
        gateway: Gateway,
        may_run: bool,
    ) -> Self {
        Self {
            module: module.to_string(),
            module_dir,
            helpers_dir,
            allowed,
            helpers,
            gateway,
            may_run,
            watch: Watch::default(),
            children: Mutex::new(HashMap::new()),
            ended: Mutex::new(VecDeque::new()),
            next: AtomicU64::new(0),
            fetching: Mutex::new(()),
        }
    }

    pub(in crate::component) fn watched(mut self, watch: Watch) -> Self {
        self.watch = watch;
        self
    }

    pub(super) fn check_allowed(&self, program: &str) -> Result<(), String> {
        let granted = self.may_run && self.allowed.iter().any(|allowed| allowed == program);
        self.watch.program(program, granted);
        if !self.may_run {
            return Err(format!(
                "{} may not start programs: a third-party module stays contained",
                self.module
            ));
        }
        if !self.allowed.iter().any(|allowed| allowed == program) {
            return Err(format!("{} does not declare {program} under permissions.run", self.module));
        }
        Ok(())
    }

    fn note_ended(&self, child: u64) {
        let mut ended = self.ended.lock().unwrap_or_else(PoisonError::into_inner);
        ended.push_back(child);
        if ended.len() <= KEPT_ENDED {
            return;
        }
        if let Some(oldest) = ended.pop_front() {
            self.children().remove(&oldest);
        }
    }

    fn children(&self) -> MutexGuard<'_, HashMap<u64, Spawned>> {
        self.children.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl Processes for Programs {
    fn ensure(&self, program: &str) -> Result<(), String> {
        self.check_allowed(program)?;
        match self.helpers.get(program) {
            Some(helper) => {
                let asset = self.asset_for(program, helper)?;
                self.fetch_helper(program, asset).map(|_| ())
            }
            None => self.resolve(program).map(|_| ()),
        }
    }

    fn spawn(&self, asked: Asked) -> Result<u64, String> {
        let binary = self.resolve(&asked.program)?;
        let kept = self
            .helpers
            .contains_key(&asked.program)
            .then(|| self.reap_stale(&asked.program));
        let child = kroma_module_host::busy_program::start(&mut self.command(&binary, &asked))
            .map_err(|error| format!("start {}: {error}", asked.program))?;
        let pid = child.id();
        if let Some(mut pids) = kept {
            pids.push(pid);
            self.note_pids(&asked.program, &pids);
        }
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        self.children().insert(id, Spawned::of(child));
        tracing::info!(module = %self.module, program = %asked.program, pid, "started a program");
        Ok(id)
    }

    fn wait(&self, child: u64, timeout: Duration) -> Result<Option<i32>, String> {
        let started = Instant::now();
        loop {
            let (outcome, streams) = {
                let mut children = self.children();
                let spawned = children.get_mut(&child).ok_or(FORGOTTEN)?;
                (spawned.poll()?, spawned.streams())
            };
            match outcome {
                Outcome::Ended(code) => return Ok(Some(code)),
                Outcome::JustEnded(code) => {
                    drained(&[&streams.0, &streams.1]);
                    self.note_ended(child);
                    return Ok(Some(code));
                }
                Outcome::Running if started.elapsed() >= timeout => return Ok(None),
                Outcome::Running => std::thread::sleep(POLL.min(timeout)),
            }
        }
    }

    fn read(&self, child: u64, which: Output, max_bytes: u32) -> Result<Vec<u8>, String> {
        let children = self.children();
        let spawned = children.get(&child).ok_or(FORGOTTEN)?;
        let stream = match which {
            Output::Stdout => &spawned.stdout,
            Output::Stderr => &spawned.stderr,
        };
        Ok(stream.take(max_bytes as usize))
    }

    fn kill(&self, child: u64, force: bool) -> Result<(), String> {
        let children = self.children();
        let spawned = children.get(&child).ok_or(FORGOTTEN)?;
        if matches!(spawned.state, State::Running(_)) {
            signal(spawned.pid, if force { libc::SIGKILL } else { libc::SIGTERM });
        }
        Ok(())
    }
}
