//! One rule a library: how many days after it was last watched a title may go.

use kroma::prelude::*;

use crate::rows::forget;

const MOST_DAYS: i64 = 3650;

/// A library, with its rule when an admin wrote one.
#[kroma::dto]
#[derive(Clone)]
pub struct RuledLibrary {
    pub id: String,
    pub name: String,
    pub days: Option<i64>,
    pub paused: bool,
}

#[kroma::dto]
pub struct RuleBody {
    days: i64,
    paused: bool,
}

#[derive(Clone, Deserialize)]
struct Row {
    library: String,
    days: i64,
    paused: i64,
}

/// A rule at work: neither paused, nor on a library that is gone.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Rule {
    pub library: String,
    pub days: i64,
}

/// Every library, in the order the server lists them.
pub async fn libraries(ctx: &Ctx) -> Result<Vec<RuledLibrary>> {
    let host = ctx.clone();
    let known = kroma::blocking(move || Ok(host.library_folders())).await?;
    let sql = "SELECT library, days, paused FROM rules";
    let rows: Vec<Row> = ctx.store().all(sql, ()).await?;
    Ok(known
        .into_iter()
        .map(|library| {
            let rule = rows.iter().find(|row| row.library == library.id);
            RuledLibrary {
                days: rule.map(|row| row.days),
                paused: rule.is_some_and(|row| row.paused != 0),
                id: library.id,
                name: library.name,
            }
        })
        .collect())
}

pub async fn at_work(ctx: &Ctx) -> Result<Vec<Rule>> {
    let libraries = libraries(ctx).await?.into_iter();
    Ok(libraries
        .filter(|library| !library.paused)
        .filter_map(|library| {
            Some(Rule {
                days: library.days?,
                library: library.id,
            })
        })
        .collect())
}

#[kroma::get("/rules", requires = "settings.manage")]
pub async fn rules(ctx: Ctx) -> Result<Vec<RuledLibrary>> {
    libraries(&ctx).await
}

#[kroma::put("/rules/{library}", requires = "settings.manage")]
pub async fn set_rule(ctx: Ctx, library: String, body: RuleBody) -> Result<()> {
    if !(1..=MOST_DAYS).contains(&body.days) {
        return Err(Error::bad_request("rules.badDays"));
    }
    if !libraries(&ctx).await?.iter().any(|one| one.id == library) {
        return Err(Error::not_found("rules.noLibrary"));
    }
    let sql = "INSERT INTO rules (library, days, paused) VALUES (?1, ?2, ?3) \
               ON CONFLICT(library) DO UPDATE SET days = ?2, paused = ?3";
    ctx.store()
        .execute(sql, (library, body.days, body.paused))
        .await?;
    Ok(())
}

#[kroma::delete("/rules/{library}", requires = "settings.manage")]
pub async fn remove_rule(ctx: Ctx, library: String) -> Result<()> {
    forget(&ctx, "DELETE FROM rules WHERE library = ?1", library).await
}
