//! A title's TMDB detail as its discover page shows it, kept between asks.

use anyhow::anyhow;

use crate::db::Pool;
use crate::model::RequestKind;

use super::answers::{keep, kept, Kept};
use super::discover::DiscoverRawDetail;
use super::Reader;

const FRESH_FOR_MS: i64 = 6 * 60 * 60_000;

/// One title's detail, in one language, read with the TMDB key `api_key`.
#[derive(Debug, Clone)]
pub struct TitleAsk {
    pub api_key: String,
    pub language: String,
    pub kind: RequestKind,
    pub tmdb_id: u64,
}

impl TitleAsk {
    /// The show `tmdb_id`'s detail in `language`.
    pub fn show(api_key: &str, language: &str, tmdb_id: u64) -> Self {
        Self {
            api_key: api_key.to_owned(),
            language: language.to_owned(),
            kind: RequestKind::Show,
            tmdb_id,
        }
    }

    // The `()` Err is the provider's own: a caller only needs to know that it failed.
    pub(crate) fn read(&self) -> Result<Option<DiscoverRawDetail>, ()> {
        let reader = Reader::new(&self.api_key, &self.language);
        reader.detail(self.kind, self.tmdb_id)
    }

    fn kept_under(&self) -> String {
        let kind = match self.kind {
            RequestKind::Movie => "movie",
            RequestKind::Show => "tv",
        };
        format!("detail:{kind}:{}:{}", self.tmdb_id, self.language)
    }
}

/// The title's detail, `None` when TMDB has no such title. Fresh for six hours;
/// past that it is answered as it is and read again behind.
pub fn title_detail(pool: &Pool, ask: TitleAsk) -> anyhow::Result<Option<DiscoverRawDetail>> {
    let key = ask.kept_under();
    let kept_under = Kept {
        key: &key,
        fresh_ms: FRESH_FOR_MS,
    };
    kept(pool, &kept_under, move || {
        ask.read().map_err(|()| anyhow!("TMDB detail failed"))
    })
}

/// Keep `detail`, just read from TMDB for `ask`, for the next [`title_detail`].
pub fn keep_title_detail(pool: &Pool, ask: &TitleAsk, detail: &DiscoverRawDetail) {
    keep(pool, &ask.kept_under(), &Some(detail));
}

#[cfg(test)]
mod tests;
