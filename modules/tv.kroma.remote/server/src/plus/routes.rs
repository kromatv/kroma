use std::sync::Arc;

use kroma::prelude::*;
use kroma::serde_json::{json, Value};

use super::licence::{Every, PriceList};
use super::service::{NewKey, Page, Problem};
use super::{Plus, PlusView};
use crate::access::RemoteAccess;

pub(crate) fn routes() -> Routes {
    routes![
        plus, plans, activate, new_key, release, rename, attach, settle, buy, manage
    ]
}

/// What an act on the licence did, with the licence as it stands after it.
#[derive(Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct PlusOutcome {
    view: PlusView,
    problem: Option<Problem>,
    /// The new licence key, shown this once.
    key: Option<String>,
    /// The page to open.
    url: Option<String>,
}

#[kroma::dto]
pub struct Activation {
    key: String,
    /// Whether to turn the direct way in on with the licence.
    direct: bool,
}

#[kroma::dto]
pub struct Naming {
    /// None for the name the server had before its owner chose one.
    name: Option<String>,
}

#[kroma::dto]
pub struct Attaching {
    /// None to take the domain away.
    domain: Option<String>,
}

#[kroma::dto]
pub struct Settling {
    /// None for the place that serves this server best.
    place: Option<String>,
}

#[kroma::dto]
pub struct Purchase {
    plan: String,
    every: Every,
    /// Whether to turn the direct way in on with the licence.
    direct: bool,
}

fn held(ctx: &Ctx) -> Result<Arc<Plus>> {
    Ok(ctx.state::<RemoteAccess>()?.plus.clone())
}

fn outcome(ctx: &Ctx, plus: &Plus, problem: Option<Problem>) -> PlusOutcome {
    PlusOutcome {
        view: plus.view(&**ctx),
        problem,
        key: None,
        url: None,
    }
}

async fn admitted(ctx: &Ctx, act: Value) -> Result<PlusOutcome> {
    let plus = held(ctx)?;
    let problem = plus.admit(ctx, act).await?;
    Ok(outcome(ctx, &plus, problem))
}

#[kroma::get("/plus", requires = "settings.manage")]
async fn plus(ctx: Ctx) -> Result<PlusView> {
    let plus = held(&ctx)?;
    plus.is_read();
    Ok(plus.view(&**ctx))
}

#[kroma::get("/plus/plans", requires = "settings.manage")]
async fn plans(ctx: Ctx) -> Result<PriceList> {
    held(&ctx)?.plans().await
}

#[kroma::put("/plus/key", requires = "settings.manage")]
async fn activate(ctx: Ctx, asked: Activation) -> Result<PlusOutcome> {
    held(&ctx)?.goes_direct(asked.direct);
    admitted(&ctx, json!({ "act": "activate", "key": asked.key.trim() })).await
}

#[kroma::post("/plus/key", requires = "settings.manage")]
async fn new_key(ctx: Ctx) -> Result<PlusOutcome> {
    let plus = held(&ctx)?;
    Ok(
        match plus.ask::<NewKey>(&ctx, json!({ "act": "key" })).await? {
            Ok(NewKey { key }) => PlusOutcome {
                key: Some(key),
                ..outcome(&ctx, &plus, None)
            },
            Err(problem) => outcome(&ctx, &plus, Some(problem)),
        },
    )
}

#[kroma::delete("/plus/key", requires = "settings.manage")]
async fn release(ctx: Ctx) -> Result<PlusOutcome> {
    let plus = held(&ctx)?;
    Ok(
        match plus
            .ask::<NewKey>(&ctx, json!({ "act": "release" }))
            .await?
        {
            Ok(NewKey { key }) => {
                plus.leave(&**ctx);
                PlusOutcome {
                    key: Some(key),
                    ..outcome(&ctx, &plus, None)
                }
            }
            Err(problem) => outcome(&ctx, &plus, Some(problem)),
        },
    )
}

#[kroma::put("/plus/name", requires = "settings.manage")]
async fn rename(ctx: Ctx, asked: Naming) -> Result<PlusOutcome> {
    admitted(&ctx, json!({ "act": "name", "name": asked.name })).await
}

#[kroma::put("/plus/domain", requires = "settings.manage")]
async fn attach(ctx: Ctx, asked: Attaching) -> Result<PlusOutcome> {
    admitted(&ctx, json!({ "act": "domain", "domain": asked.domain })).await
}

#[kroma::put("/plus/place", requires = "settings.manage")]
async fn settle(ctx: Ctx, asked: Settling) -> Result<PlusOutcome> {
    admitted(&ctx, json!({ "act": "place", "place": asked.place })).await
}

#[kroma::post("/plus/purchase", requires = "settings.manage")]
async fn buy(ctx: Ctx, asked: Purchase) -> Result<PlusOutcome> {
    let plus = held(&ctx)?;
    let act = json!({ "act": "buy", "plan": asked.plan, "every": asked.every });
    let answered = plus.ask::<Page>(&ctx, act).await?;
    if answered.is_ok() {
        plus.goes_direct(asked.direct);
        plus.is_bought();
    }
    Ok(opening(&ctx, &plus, answered))
}

#[kroma::post("/plus/management", requires = "settings.manage")]
async fn manage(ctx: Ctx) -> Result<PlusOutcome> {
    let plus = held(&ctx)?;
    let answered = plus.ask::<Page>(&ctx, json!({ "act": "manage" })).await?;
    Ok(opening(&ctx, &plus, answered))
}

fn opening(ctx: &Ctx, plus: &Plus, answered: Result<Page, Problem>) -> PlusOutcome {
    let (url, problem) = match answered {
        Ok(Page { url }) => (Some(url), None),
        Err(problem) => (None, Some(problem)),
    };
    PlusOutcome {
        url,
        ..outcome(ctx, plus, problem)
    }
}
