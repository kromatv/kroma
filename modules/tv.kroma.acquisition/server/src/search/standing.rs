//! One title as the rules see it: the profile it is judged by and the files it
//! holds, judged.

use anyhow::Result;
use kroma::db;
use kroma::domain::{MonitoredTitle, RequestKind};
use kroma::host::HostStorage;
use kroma_scene::{Language, QualityProfile, Rules};

use crate::rules::files::{judge_title_files, JudgedFile};
use crate::rules::{original_language, RuleBook};
use crate::search::judge::Judge;

pub(crate) type TitleKey = (RequestKind, u64);

pub(crate) struct Standing<'a> {
    pub(crate) title: TitleKey,
    pub(crate) profile: &'a QualityProfile,
    pub(crate) files: Vec<JudgedFile>,
    rules: Rules<'a>,
    original: Option<Language>,
}

impl RuleBook {
    /// Where `title` stands under its own profile.
    pub(crate) fn standing<S: HostStorage>(
        &self,
        state: &S,
        title: TitleKey,
    ) -> Result<Standing<'_>> {
        let profile = self.profile_for(state, title.0, title.1)?;
        self.standing_under(state, title, profile)
    }

    /// Where `title` stands under a profile already read for it.
    pub(crate) fn standing_under<'a, S: HostStorage>(
        &'a self,
        state: &S,
        title: TitleKey,
        profile: &'a QualityProfile,
    ) -> Result<Standing<'a>> {
        let (kind, tmdb_id) = title;
        let original = original_language(state, kind, tmdb_id)?;
        let rules = self.rules(profile);
        let files = judge_title_files(state, kind, tmdb_id, &rules, original.as_ref())?;
        Ok(Standing {
            title,
            profile,
            files,
            rules,
            original,
        })
    }
}

impl Standing<'_> {
    pub(crate) fn judge(&self) -> Judge<'_> {
        Judge::for_title(self.rules, self.original.as_ref(), &self.files)
    }
}

pub(crate) fn monitored_titles<S: HostStorage>(state: &S) -> Result<Vec<MonitoredTitle>> {
    let conn = state.db().get()?;
    Ok(db::list_monitored(&conn)?)
}
