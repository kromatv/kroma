//! The rows installed modules add to a viewer's home, laid after the admin's
//! curated rows and held to the same page as every other row.

use crate::services::home_rows::{HomeRows, ModuleRow, POINT};

use super::board::{Board, CLAIM_THEME, Draft};

impl Board<'_> {
    /// The rows the modules answering `home-row` ask for, each keeping the
    /// titles the catalogue holds. A Kids profile asks no module.
    pub(super) fn contributed(&self) -> Vec<Draft> {
        kroma_module_host::service::<HomeRows>(self.state.as_ref())
            .filter(|_| self.asks_modules())
            .map(|home_rows| {
                let arrangement = crate::modules::arrangement(&self.state.settings, POINT);
                home_rows.rows(&self.viewer.user_id, self.locale, &arrangement)
            })
            .unwrap_or_default()
            .into_iter()
            .map(|row| self.drafted(row))
            .collect()
    }

    fn asks_modules(&self) -> bool {
        self.state
            .account_cache
            .profile(&self.viewer.user_id)
            .is_ok_and(|profile| !profile.wears_kids())
    }

    fn drafted(&self, row: ModuleRow) -> Draft {
        let held = row
            .ids
            .into_iter()
            .filter(|id| self.catalog.get(id).is_some())
            .collect();
        Draft::rail(format!("module:{}:{}", row.module, row.id), row.title, held)
            .claiming(CLAIM_THEME)
            .explained(row.reason)
    }
}
