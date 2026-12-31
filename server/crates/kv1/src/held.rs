use std::sync::{Mutex, MutexGuard, PoisonError};

/// What `mutex` holds, also once a thread that had it was stopped by a fault.
pub(crate) fn held<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
