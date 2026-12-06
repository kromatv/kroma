//! Requests sent down a client's event socket, each waited on by the call that
//! sent it until the client answers, under a random id the answer quotes.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use tokio::sync::oneshot;

/// The open requests, each with who it went to (`To`) and the answer it waits
/// for (`T`).
pub struct Awaited<To, T> {
    open: Mutex<HashMap<String, Waiting<To, T>>>,
}

struct Waiting<To, T> {
    to: To,
    answer: oneshot::Sender<T>,
}

impl<To, T> Default for Awaited<To, T> {
    fn default() -> Self {
        Self {
            open: Mutex::new(HashMap::new()),
        }
    }
}

impl<To: Clone, T> Awaited<To, T> {
    /// Opens a request to `to`, unless `most` open requests already went to
    /// someone `alike` matches. It stays open until the returned [`Awaiting`]
    /// is answered or dropped.
    pub fn open_within(
        &self,
        to: To,
        most: usize,
        alike: impl Fn(&To) -> bool,
    ) -> Option<Awaiting<'_, To, T>> {
        let mut open = self.lock();
        if open.values().filter(|w| alike(&w.to)).count() >= most {
            return None;
        }
        let request_id = kroma_primitives::random_token();
        let (answer, reply) = oneshot::channel();
        open.insert(request_id.clone(), Waiting { to, answer });
        Some(Awaiting {
            awaited: self,
            request_id,
            reply,
        })
    }

    /// Who the open request `request_id` went to.
    pub fn addressee(&self, request_id: &str) -> Option<To> {
        self.lock().get(request_id).map(|w| w.to.clone())
    }

    /// Hands `answer` to the call waiting on `request_id`. False when no such
    /// request is open or its call stopped waiting.
    pub fn settle(&self, request_id: &str, answer: T) -> bool {
        let waiting = self.lock().remove(request_id);
        waiting.is_some_and(|w| w.answer.send(answer).is_ok())
    }

    /// Closes every open request that went to someone `gone` matches, so the
    /// calls waiting on them stop at once.
    pub fn close(&self, gone: impl Fn(&To) -> bool) {
        self.lock().retain(|_, w| !gone(&w.to));
    }
}

impl<To, T> Awaited<To, T> {
    fn lock(&self) -> MutexGuard<'_, HashMap<String, Waiting<To, T>>> {
        self.open.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// One open request. Dropping it closes the request, whichever way the wait
/// ended.
pub struct Awaiting<'a, To, T> {
    awaited: &'a Awaited<To, T>,
    request_id: String,
    reply: oneshot::Receiver<T>,
}

impl<To, T> Awaiting<'_, To, T> {
    /// The id the client has to quote in its answer.
    pub fn request_id(&self) -> &str {
        &self.request_id
    }

    /// The answer, or `None` when none came `within` or the request was
    /// closed first.
    pub async fn answer(&mut self, within: Duration) -> Option<T> {
        tokio::time::timeout(within, &mut self.reply)
            .await
            .ok()?
            .ok()
    }
}

impl<To, T> Drop for Awaiting<'_, To, T> {
    fn drop(&mut self) {
        self.awaited.lock().remove(&self.request_id);
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::Awaited;

    const SOON: Duration = Duration::from_millis(50);

    #[tokio::test]
    async fn an_answer_reaches_the_call_waiting_on_it() {
        let awaited: Awaited<&str, u32> = Awaited::default();
        let mut waiting = awaited.open_within("tv", 1, |_| true).unwrap();

        let settled = awaited.settle(waiting.request_id(), 7);

        assert!(settled);
        assert_eq!(waiting.answer(SOON).await, Some(7));
    }

    #[tokio::test]
    async fn a_request_nobody_answers_ends_empty() {
        let awaited: Awaited<&str, u32> = Awaited::default();
        let mut waiting = awaited.open_within("tv", 1, |_| true).unwrap();

        assert_eq!(waiting.answer(SOON).await, None);
    }

    #[tokio::test]
    async fn a_closed_request_ends_at_once() {
        let awaited: Awaited<&str, u32> = Awaited::default();
        let mut waiting = awaited.open_within("tv", 1, |_| true).unwrap();

        awaited.close(|to| *to == "tv");

        assert_eq!(waiting.answer(Duration::from_secs(60)).await, None);
    }

    #[test]
    fn a_dropped_request_is_no_longer_open() {
        let awaited: Awaited<&str, u32> = Awaited::default();
        let waiting = awaited.open_within("tv", 1, |_| true).unwrap();
        let request_id = waiting.request_id().to_string();

        drop(waiting);

        assert!(!awaited.settle(&request_id, 7));
        assert!(awaited.open_within("tv", 1, |_| true).is_some());
    }

    #[test]
    fn no_more_requests_open_than_the_bound_for_the_same_addressee() {
        let awaited: Awaited<&str, u32> = Awaited::default();
        let _first = awaited.open_within("tv", 1, |to| *to == "tv").unwrap();

        let second = awaited.open_within("tv", 1, |to| *to == "tv");
        let other = awaited.open_within("radio", 1, |to| *to == "radio");

        assert!(second.is_none());
        assert!(other.is_some());
    }

    #[test]
    fn an_open_request_names_who_it_went_to() {
        let awaited: Awaited<&str, u32> = Awaited::default();
        let waiting = awaited.open_within("tv", 1, |_| true).unwrap();

        assert_eq!(awaited.addressee(waiting.request_id()), Some("tv"));
        assert_eq!(awaited.addressee("another"), None);
    }
}
