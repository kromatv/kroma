use kroma::host::{Audience, NotificationSpec};
use kroma::prelude::*;

pub struct Week;

impl Module for Week {
    fn jobs(&self) -> Jobs {
        Jobs::new()
            .category("library")
            .cron("week.new-films", "0 18 * * 5", tell_everyone)
    }
}

const NEW_FILMS: &str = "
    SELECT title FROM items
    WHERE kind = 'movie'
      AND datetime(added_at) > datetime('now', '-7 days')
    ORDER BY added_at DESC";

async fn tell_everyone(ctx: Ctx) -> Result {
    let films: Vec<String> = ctx.db().all(NEW_FILMS, ()).await?;
    let Some(newest) = films.first() else {
        return Ok(());
    };

    let notice = NotificationSpec::declared("tv.acme.week/new-films")
        .param("count", films.len().to_string())
        .param("title", newest)
        .link("/movies");
    ctx.notify(&Audience::Everyone, &notice);
    Ok(())
}

#[cfg(test)]
mod tests;
