use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

const KEPT_FOR: Duration = Duration::from_secs(6 * 60 * 60);

struct Visitor {
    id: String,
    since: Instant,
}

#[derive(Default)]
pub(super) struct Visitors(Mutex<HashMap<String, Visitor>>);

impl Visitors {
    pub(super) fn known(&self, client: &str, now: Instant) -> Option<String> {
        self.lock()
            .get(client)
            .filter(|visitor| now.duration_since(visitor.since) < KEPT_FOR)
            .map(|visitor| visitor.id.clone())
    }

    pub(super) fn remember(&self, client: &str, id: &str, since: Instant) {
        let visitor = Visitor {
            id: id.to_string(),
            since,
        };
        self.lock().insert(client.to_string(), visitor);
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<String, Visitor>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_visitor_is_known_to_its_own_client_for_six_hours() {
        let visitors = Visitors::default();
        let now = Instant::now();
        visitors.remember("visionos", "v1", now);

        let known = [
            visitors.known("visionos", now + KEPT_FOR - Duration::from_secs(1)),
            visitors.known("visionos", now + KEPT_FOR),
            visitors.known("android", now),
        ];

        assert_eq!(known, [Some("v1".to_string()), None, None]);
    }

    #[test]
    fn a_fresh_visitor_replaces_the_one_before_it() {
        let visitors = Visitors::default();
        let now = Instant::now();
        visitors.remember("visionos", "v1", now);

        visitors.remember("visionos", "v2", now);

        assert_eq!(visitors.known("visionos", now).as_deref(), Some("v2"));
    }
}
