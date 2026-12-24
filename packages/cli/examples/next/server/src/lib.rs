use kroma::http::Fetch;
use kroma::prelude::*;
use kroma::serde_json::Value;
use kroma::ui::{ActionCall, ActionResult};

const TVMAZE: &str = "https://api.tvmaze.com";

pub struct Next;

impl Module for Next {
    fn routes(&self) -> Routes {
        routes![next_episode]
    }
}

#[kroma::post("/next")]
async fn next_episode(
    ctx: Ctx,
    _user: User,
    show: ActionCall,
) -> Result<ActionResult> {
    let sql = "SELECT title FROM shows WHERE id = ?1";
    let title: String = ctx.db().one(sql, (show.id,)).await?;

    let asked = title.clone();
    let date =
        kroma::blocking(move || next_date(TVMAZE, &asked)).await?;

    let answer = match date {
        Some(date) => {
            ActionResult::notice("next.airs").with("date", date)
        }
        None => ActionResult::notice("next.unknown"),
    };
    Ok(answer.with("title", title))
}

fn next_date(host: &str, title: &str) -> Result<Option<String>> {
    let found = Fetch::new()
        .purpose("episodes")
        .query("q", title)
        .query("embed", "nextepisode")
        .get(&format!("{host}/singlesearch/shows"))?;
    if found.status == 404 {
        return Ok(None);
    }
    let show: Value = found.ensure_ok()?.json()?;
    let date = show.pointer("/_embedded/nextepisode/airdate");
    Ok(date.and_then(Value::as_str).map(String::from))
}

#[cfg(test)]
mod tests;
