//! The sound of a film, as KV1 plays it to what listens in the background.

use std::path::Path;
use std::thread;

use kv1::{Film, Form};

use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::Cancel;
use crate::{indexes, page_cache};

pub use kv1::Listening;

/// Has `work` listen to the sound number `track` of the film at `path` from `from`
/// seconds on. It goes behind everything a viewer waits on, in one of the turns
/// ffmpeg takes. A film KV1 does not read is an error, and so is one `stop` calls
/// off.
#[tracing::instrument(level = "trace", skip_all, name = "kv1::listen")]
pub fn listen<T: Send>(
    path: &Path,
    (track, from): (usize, f64),
    (stop, work): (
        Cancel<'_>,
        impl FnOnce(Listening<'_>) -> Result<T, String> + Send,
    ),
) -> Result<T, String> {
    read_last(path, track, (stop, |film| {
        let listening = film.listen(from).ok_or("its sound is only ever kept")?;
        let heard = work(listening)?;
        (!stop()).then_some(heard).ok_or_else(|| "cancelled".to_owned())
    }))
}

/// Has `work` read the film for its sound number `track`, after all else does.
pub(crate) fn read_last<T: Send>(
    path: &Path,
    track: usize,
    (stop, work): (Cancel<'_>, impl FnOnce(&Film) -> Result<T, String> + Send),
) -> Result<T, String> {
    let film = indexes::open_made(path, &[(track, Form::Stereo.into())], &|| !stop());
    let film = film.map_err(|unread| unread.to_string())?;
    let _permit = ffmpeg_gate::acquire_cancellable(Footprint::LIGHT, stop).ok_or("cancelled")?;
    let _released = page_cache::release_while_reading(path);
    let read = || {
        ffmpeg_gate::come_last();
        work(&film)
    };
    let done = thread::scope(|threads| threads.spawn(read).join());
    done.unwrap_or_else(|_| Err("its sound cannot be read".to_owned()))
}
