use std::collections::HashMap;
use std::sync::atomic::Ordering;
use std::sync::{Arc, MutexGuard, PoisonError};

use crate::infra::events::ServerEvent;
use crate::state::SharedState;

use super::run::{run_job, Launch};
use super::{now_ms, JobKey, JobManager, RunHandle, Runner, TriggerError};

#[cfg(test)]
mod tests;

impl JobManager {
    /// Trigger a job now (manual or scheduled). Returns the new run id.
    pub fn trigger(
        self: &Arc<Self>,
        state: SharedState,
        job: JobKey,
        trigger: &'static str,
    ) -> std::result::Result<String, TriggerError> {
        let runner = self.runner_of(job).ok_or(TriggerError::Unknown)?;
        let started_ms = now_ms();
        let run_id = self.next_run_id(job, started_ms);
        let handle = Arc::new(RunHandle::new(run_id.clone(), job.as_str().to_string()));
        self.reserve(job, &handle)?;
        state.events.publish(ServerEvent::JobStarted {
            key: job.as_str().to_string(),
            run_id: run_id.clone(),
        });
        let launch = Launch {
            manager: self.clone(),
            state,
            runner,
            handle,
            job,
            trigger,
            started_ms,
        };
        tokio::task::spawn_blocking(move || run_job(launch));
        Ok(run_id)
    }

    fn runner_of(&self, job: JobKey) -> Option<Runner> {
        if let Some(builtin) = self.jobs.get(&job) {
            return Some(Runner::Local(builtin.run));
        }
        let remote = self.remote.read().unwrap();
        remote
            .get(job.as_str())
            .map(|r| Runner::Remote(r.run.clone()))
    }

    fn next_run_id(&self, job: JobKey, started_ms: i64) -> String {
        let n = self.counter.fetch_add(1, Ordering::Relaxed);
        format!("{}-{started_ms}-{n}", job.as_str().replace('.', "_"))
    }

    fn reserve(
        &self,
        job: JobKey,
        handle: &Arc<RunHandle>,
    ) -> std::result::Result<(), TriggerError> {
        let mut running = self.running.write().unwrap();
        if running.contains_key(&job) {
            return Err(TriggerError::AlreadyRunning);
        }
        running.insert(job, handle.clone());
        if self.stopping.load(Ordering::Relaxed) {
            handle.interrupt();
        }
        Ok(())
    }

    /// Runs `job` now, or once more after the run in progress, so that what
    /// changed while the job was running is not left unread. Any number of
    /// such requests during one run ask for one more run, not one each.
    pub fn trigger_after(
        self: &Arc<Self>,
        state: SharedState,
        job: JobKey,
        trigger: &'static str,
    ) -> std::result::Result<(), TriggerError> {
        self.asked_again().insert(job, trigger);
        match self.trigger(state, job, trigger) {
            Ok(_) => {
                self.asked_again().remove(&job);
                Ok(())
            }
            Err(TriggerError::AlreadyRunning) => Ok(()),
            Err(unknown) => {
                self.asked_again().remove(&job);
                Err(unknown)
            }
        }
    }

    /// Starts the run a [`trigger_after`](Self::trigger_after) asked for while
    /// `job` was running. Called once that run has left the running set.
    pub(super) fn run_again(self: &Arc<Self>, state: &SharedState, job: JobKey) {
        let asked = self.asked_again().remove(&job);
        if let Some(trigger) = asked {
            let _ = self.trigger(state.clone(), job, trigger);
        }
    }

    fn asked_again(&self) -> MutexGuard<'_, HashMap<JobKey, &'static str>> {
        self.again.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Cancels every running job, and every one that starts from now on, because
    /// the server is stopping: each run ends `cancelled` with the restart as its
    /// error, so the next boot takes up the pipeline stages among them. Each job
    /// observes its flag at the next poll tick, so poll
    /// [`running_count`](Self::running_count) for the drain.
    pub fn interrupt_all(&self) {
        self.stopping.store(true, Ordering::Relaxed);
        for handle in self.running.read().unwrap().values() {
            handle.interrupt();
        }
    }

    pub fn running_count(&self) -> usize {
        self.running.read().unwrap().len()
    }

    /// The jobs running now by name, for a line of the log.
    pub fn running_names(&self) -> String {
        let running = self.running.read().unwrap();
        let mut names: Vec<&str> = running.keys().map(|job| job.as_str()).collect();
        names.sort_unstable();
        names.join(", ")
    }

    /// Returns false if the job is not running.
    pub fn cancel(&self, job: JobKey) -> bool {
        if let Some(handle) = self.running.read().unwrap().get(&job) {
            handle.request_cancel();
            true
        } else {
            false
        }
    }
}
