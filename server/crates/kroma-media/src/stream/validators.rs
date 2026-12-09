use std::borrow::Cow;
use std::fs::Metadata;
use std::time::UNIX_EPOCH;

use axum::http::{header, HeaderMap, HeaderValue};
use time::macros::format_description;
use time::OffsetDateTime;

pub(super) struct Validators {
    etag: HeaderValue,
    last_modified: HeaderValue,
}

impl Validators {
    pub(super) fn of(metadata: &Metadata) -> Option<Self> {
        let modified = metadata.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
        let tag = format!("\"{:x}-{:x}\"", metadata.len(), modified.as_nanos());
        let at =
            OffsetDateTime::from_unix_timestamp(i64::try_from(modified.as_secs()).ok()?).ok()?;
        let date = at
            .format(format_description!(
                "[weekday repr:short], [day] [month repr:short] [year] [hour]:[minute]:[second] GMT"
            ))
            .ok()?;
        Some(Self {
            etag: HeaderValue::from_str(&tag).ok()?,
            last_modified: HeaderValue::from_str(&date).ok()?,
        })
    }

    pub(super) fn stamp(&self, headers: &mut HeaderMap) {
        headers.insert(header::ETAG, self.etag.clone());
        headers.insert(header::LAST_MODIFIED, self.last_modified.clone());
    }

    fn still_names(&self, held: &HeaderValue) -> bool {
        held == self.etag || held == self.last_modified
    }
}

pub(super) fn honoured<'a>(
    req: &'a HeaderMap,
    validators: Option<&Validators>,
) -> Cow<'a, HeaderMap> {
    let Some(held) = req.get(header::IF_RANGE) else {
        return Cow::Borrowed(req);
    };
    if validators.is_some_and(|v| v.still_names(held)) {
        return Cow::Borrowed(req);
    }
    let mut whole = req.clone();
    whole.remove(header::RANGE);
    Cow::Owned(whole)
}
