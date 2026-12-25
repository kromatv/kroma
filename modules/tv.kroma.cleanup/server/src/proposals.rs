//! The list an admin confirms: what the rules match, and what removing it frees.

use kroma::prelude::*;

use crate::space::{self, Space};
use crate::titles::{self, Title};
use crate::{matches, removals};

/// A film or an episode that could go. `days` is what its rule asks for, and
/// `frees` leaves out what a download still holds.
#[kroma::dto]
pub struct Proposal {
    pub title: Title,
    pub days: i64,
    pub last_played: i64,
    pub size: i64,
    pub frees: i64,
}

#[kroma::get("/proposals", requires = "settings.manage")]
pub async fn proposals(ctx: Ctx) -> Result<Vec<Proposal>> {
    let mut found = matches::every(&ctx).await?;
    for item in removals::on_their_way(&ctx).await? {
        found.remove(&item);
    }
    let items: Vec<String> = found.keys().cloned().collect();
    let titles = titles::named(&ctx, &items).await?;
    let files = space::files_of(&ctx, &items).await?;
    kroma::blocking(move || {
        let measured = |title: &Title| space::taken_by(files.get(&title.item)?);
        let listed = titles.into_iter().filter_map(|title| {
            let Space { size, frees } = measured(&title)?;
            let matched = found.get(&title.item)?;
            Some(Proposal {
                days: matched.days,
                last_played: matched.last_played,
                title,
                size,
                frees,
            })
        });
        Ok(listed.collect())
    })
    .await
}
