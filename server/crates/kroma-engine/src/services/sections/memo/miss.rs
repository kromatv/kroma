//! Why an entry was built while its caller waited, named as a span so the
//! performance reports count each reason apart.

use super::Inputs;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Miss {
    Unheld,
    Watching,
    Choosing,
    Catalogue,
    Settings,
}

impl Miss {
    pub(super) fn between(held: &Inputs, now: &Inputs) -> Self {
        let (was, is) = (&held.activity, &now.activity);
        if (&was.progress, &was.watched) != (&is.progress, &is.watched) {
            Self::Watching
        } else if (&was.listed, was.taste, held.moved) != (&is.listed, is.taste, now.moved) {
            Self::Choosing
        } else if held.catalog != now.catalog {
            Self::Catalogue
        } else {
            Self::Settings
        }
    }

    pub(super) fn built<V>(self, build: impl FnOnce() -> Option<V>) -> Option<V> {
        let span = match self {
            Self::Unheld => tracing::trace_span!("built_unheld"),
            Self::Watching => tracing::trace_span!("built_after_watching"),
            Self::Choosing => tracing::trace_span!("built_after_choosing"),
            Self::Catalogue => tracing::trace_span!("built_after_catalogue"),
            Self::Settings => tracing::trace_span!("built_after_settings"),
        };
        span.in_scope(build)
    }
}

#[cfg(test)]
mod tests;
