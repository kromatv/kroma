//! Work shared out to a few threads.

use std::sync::Mutex;
use std::thread;

/// What `work` gives for each of `items`, in their order, done by at most
/// `workers` threads at once. The threads count toward the job that asks.
pub(crate) fn share_out<T: Sync, R: Send>(
    items: &[T],
    workers: usize,
    work: impl Fn(&T) -> R + Sync,
) -> Vec<R> {
    let mut answers: Vec<Option<R>> = items.iter().map(|_| None).collect();
    let queue = Mutex::new(items.iter().zip(&mut answers));
    let next = || queue.lock().unwrap().next();
    thread::scope(|scope| {
        for _ in 0..workers.max(1).min(items.len()) {
            scope.spawn(kroma_perf::carry(|| {
                while let Some((item, answer)) = next() {
                    *answer = Some(work(item));
                }
            }));
        }
    });
    answers.into_iter().flatten().collect()
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
    use std::sync::Barrier;
    use std::time::Duration;

    use super::*;

    #[test]
    fn every_item_is_answered_in_its_place_whoever_took_it() {
        let answers = share_out(&[30, 10, 20], 3, |ms| {
            thread::sleep(Duration::from_millis(*ms));
            ms + 1
        });

        assert_eq!(answers, [31, 11, 21]);
    }

    #[test]
    fn as_many_items_are_worked_on_at_once_as_there_are_workers() {
        let two_there = Barrier::new(2);
        let (running, most) = (AtomicUsize::new(0), AtomicUsize::new(0));

        share_out(&[(); 6], 2, |()| {
            most.fetch_max(running.fetch_add(1, SeqCst) + 1, SeqCst);
            two_there.wait();
            running.fetch_sub(1, SeqCst);
        });

        assert_eq!(most.into_inner(), 2);
    }

    #[test]
    fn no_worker_still_does_the_work_and_no_item_asks_for_none() {
        assert_eq!(share_out(&[1, 2], 0, |n| n * 2), [2, 4]);
        assert!(share_out(&[(); 0], 4, |()| 1).is_empty());
    }
}
