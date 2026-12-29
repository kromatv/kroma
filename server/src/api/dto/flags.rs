use serde::Serialize;

use crate::model::flags::{Audience, Stage};
use crate::model::PublicUser;

/// One feature an owner can turn on and off, named in the reader's language.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FlagView {
    pub key: &'static str,
    pub stage: Stage,
    pub name: String,
    pub hint: String,
    pub audience: Audience,
}

/// `GET /api/admin/flags`: the features in the order they are declared, and
/// the accounts one can be given to.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FlagsView {
    pub flags: Vec<FlagView>,
    pub people: Vec<PublicUser>,
}
