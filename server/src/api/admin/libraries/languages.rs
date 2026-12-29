use axum::http::StatusCode;
use axum::response::Response;
use serde::Deserialize;

use crate::api::error::lerr_for;
use crate::api::patch::present;
use crate::i18n::content_locales;
use crate::model::{LibraryLanguages, User};
use crate::services::settings::LibraryDef;

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LanguagesPatch {
    #[serde(default, deserialize_with = "present")]
    pub language: Option<Option<String>>,
    #[serde(default, deserialize_with = "present")]
    pub second_language: Option<Option<String>>,
}

impl LanguagesPatch {
    pub(super) fn applied_to(self, held: LibraryLanguages) -> LibraryLanguages {
        LibraryLanguages {
            language: self.language.unwrap_or(held.language),
            second_language: self.second_language.unwrap_or(held.second_language),
        }
        .tidied()
    }

    pub(super) fn refuse_unkept(&self, user: &User) -> Result<(), Response> {
        let asked = [&self.language, &self.second_language];
        let kept = |language: &String| content_locales().contains(&language.as_str());
        if asked.into_iter().flatten().flatten().all(kept) {
            return Ok(());
        }
        Err(lerr_for(
            user,
            StatusCode::BAD_REQUEST,
            "error.libraryLanguageUnknown",
        ))
    }
}

pub(super) fn nothing_else_changed(before: &LibraryDef, after: &LibraryDef) -> bool {
    let read_as_after = LibraryDef {
        languages: after.languages.clone(),
        ..before.clone()
    };
    before.languages != after.languages && read_as_after == *after
}
