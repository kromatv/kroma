use crate::api::visibility::{Viewer, item_in_scope};
use crate::model::{CastPlayback, MediaItem};
use crate::state::SharedState;

pub(crate) struct Playing {
    pub playback: Option<CastPlayback>,
    pub item: Option<MediaItem>,
}

/// What `receiver_id` reports playing, as its roster row may keep it. The title
/// is read only when the row does not hold it yet, and one kept from the
/// receiver's account reads as nothing playing.
pub(crate) async fn playing(
    state: &SharedState,
    viewer: &Viewer,
    (receiver_id, playback): (&str, Option<CastPlayback>),
) -> Playing {
    let wanted = playback
        .as_ref()
        .filter(|pb| state.cast.wants_item(receiver_id, &pb.item_id))
        .map(|pb| pb.item_id.clone());
    let Some(item_id) = wanted else {
        return Playing {
            playback,
            item: None,
        };
    };
    match item_in_scope(state, viewer, item_id).await {
        Some(item) => Playing {
            playback,
            item: Some(item),
        },
        None => Playing {
            playback: None,
            item: None,
        },
    }
}

#[cfg(test)]
mod tests;
