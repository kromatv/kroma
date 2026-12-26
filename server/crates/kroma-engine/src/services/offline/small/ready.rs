use crate::model::{
    Audience, Kind, MediaItem, NotificationEvent, NotificationSpec, NotificationSubject,
};
use crate::services::notify;
use crate::state::AppState;

pub(super) fn tell(state: &AppState, waited: &[String], item: &MediaItem) {
    let spec = spec(item);
    for user_id in waited {
        notify::emit(state, &Audience::user(user_id), &spec);
    }
}

pub(super) fn title_of(item: &MediaItem) -> String {
    match (&item.show_title, item.season, item.episode) {
        (Some(show), Some(season), Some(episode)) => format!("{show} S{season:02}E{episode:02}"),
        _ => item.title.clone(),
    }
}

pub(super) fn spec(item: &MediaItem) -> NotificationSpec {
    let subject = if item.kind == Kind::Movie {
        NotificationSubject::movie(&item.id)
    } else {
        NotificationSubject::episode(&item.id)
    };
    let poster = item.metadata.as_ref().and_then(|meta| meta.poster_url.clone());
    NotificationSpec::new(
        NotificationEvent::DownloadReady,
        "notifications.download.ready.title",
        "notifications.download.ready.body",
    )
    .param("title", title_of(item))
    .subject(subject)
    .link(format!("/movies/{}", item.id))
    .image(poster)
}
