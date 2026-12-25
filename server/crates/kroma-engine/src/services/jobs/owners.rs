use super::{JobKey, JobManager};

impl JobManager {
    /// Holds `key` for the module `owner`, so no other module's runner replaces
    /// its own: true when the key was free or is already `owner`'s, false when a
    /// built-in job or another module holds it, which then keeps it.
    pub fn claim_remote(&self, key: &'static str, owner: &str) -> bool {
        if self.jobs.contains_key(key) {
            return false;
        }
        let mut owners = self.remote_owners.write().unwrap();
        owners
            .entry(JobKey(key))
            .or_insert_with(|| owner.to_string())
            == owner
    }

    /// Frees every key the module `owner` holds and takes its jobs off the
    /// list, so another module can register them once `owner` is uninstalled.
    pub fn forget_owner(&self, owner: &str) {
        let freed = self.release_keys(owner);
        self.remote
            .write()
            .unwrap()
            .retain(|_, job| !freed.contains(&job.key));
        self.schedules
            .write()
            .unwrap()
            .retain(|key, _| !freed.contains(key));
        self.remote_order
            .write()
            .unwrap()
            .retain(|key| !freed.contains(key));
    }

    fn release_keys(&self, owner: &str) -> Vec<JobKey> {
        let mut owners = self.remote_owners.write().unwrap();
        let freed = owners
            .iter()
            .filter(|(_, held_by)| *held_by == owner)
            .map(|(key, _)| *key)
            .collect();
        owners.retain(|_, held_by| held_by != owner);
        freed
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::model::Category;
    use crate::services::jobs::test_support::TEST_BUILTIN;
    use crate::services::jobs::{JobContext, RemoteRun};

    #[test]
    fn a_job_key_one_module_holds_is_claimed_by_no_other() {
        let m = JobManager::default();

        let first = m.claim_remote("mod.sweep", "tv.kroma.one");
        let second = m.claim_remote("mod.sweep", "tv.kroma.two");
        let again = m.claim_remote("mod.sweep", "tv.kroma.one");

        assert_eq!((first, second, again), (true, false, true));
    }

    #[test]
    fn a_built_in_job_key_is_claimed_by_no_module() {
        let mut m = JobManager::default();
        m.register(&TEST_BUILTIN);

        let claimed = m.claim_remote("test.job", "tv.kroma.one");

        assert!(!claimed);
    }

    #[test]
    fn an_uninstalled_module_frees_its_job_keys_and_no_other() {
        let m = JobManager::default();
        m.claim_remote("one.sweep", "tv.kroma.one");
        m.claim_remote("two.sweep", "tv.kroma.two");

        m.forget_owner("tv.kroma.one");

        let freed = m.claim_remote("one.sweep", "tv.kroma.three");
        let kept = m.claim_remote("two.sweep", "tv.kroma.three");
        assert_eq!((freed, kept), (true, false));
    }

    #[test]
    fn an_uninstalled_module_s_jobs_leave_the_list() {
        let m = JobManager::default();
        let run: RemoteRun = Arc::new(|_ctx: &JobContext| Ok(()));
        m.claim_remote("one.sweep", "tv.kroma.one");
        m.register_remote("one.sweep", Category::Maintenance, None, run);

        m.forget_owner("tv.kroma.one");

        assert_eq!(m.resolve("one.sweep"), None);
        assert!(m.remote_order.read().unwrap().is_empty());
        assert!(m.schedules.read().unwrap().is_empty());
    }
}
