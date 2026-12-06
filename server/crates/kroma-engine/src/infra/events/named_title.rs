use std::future::Future;

use tokio::sync::OnceCell;

use crate::db::TitleAccess;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TitleKind {
    Item,
    Show,
}

/// The one title an event names. What keeps it from a viewer is read by the
/// first socket that asks and shared with every other socket the event
/// reaches, so a busy bus costs one read per event, not one per socket.
#[derive(Debug)]
pub struct NamedTitle {
    pub kind: TitleKind,
    pub id: String,
    access: OnceCell<Option<TitleAccess>>,
}

impl NamedTitle {
    pub fn new(kind: TitleKind, id: &str) -> Self {
        NamedTitle {
            kind,
            id: id.to_string(),
            access: OnceCell::new(),
        }
    }

    /// What the title is held to, read by `read` unless an earlier socket
    /// already read it. `None` for a title the catalogue no longer holds, and
    /// for a failed read, which the next socket tries again.
    pub async fn access<F, Fut, E>(&self, read: F) -> Option<&TitleAccess>
    where
        F: FnOnce() -> Fut,
        Fut: Future<Output = Result<Option<TitleAccess>, E>>,
    {
        self.access.get_or_try_init(read).await.ok()?.as_ref()
    }
}

impl PartialEq for NamedTitle {
    fn eq(&self, other: &Self) -> bool {
        self.kind == other.kind && self.id == other.id
    }
}

impl Eq for NamedTitle {}
