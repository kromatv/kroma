//! The rules editor's API: profiles, custom formats and size limits, a box to
//! test them against a release name, and how one title's files measure up.

use kroma::domain::RequestKind;
use kroma::prelude::*;
use kroma::primitives::now_ms;
use kroma::Host;
use kroma_scene::{CustomFormat, FormatSet, Quality, QualityProfile, Sizes};

use super::files::{JudgedFile, held_units, judge_title_files, unit_below_target};
use super::{load, original_language, set_default_profile, store};
use crate::http::{bad, require_any, run, READERS};
use crate::wire::{Acknowledged, Opaque};

pub fn routes() -> Routes {
    let title = Router::new()
        .route("/acquisition/titles/{kind}/{tmdb_id}", get(title))
        .route(
            "/acquisition/titles/{kind}/{tmdb_id}/profile",
            put(title_profile),
        );
    routes![
        rules,
        save_profile,
        delete_profile,
        make_default,
        save_format,
        delete_format,
        save_sizes
    ]
    .merge(super::blocklist::routes())
    .merge(super::judgement::routes())
    .merge(title)
}

const DONE: Acknowledged = Acknowledged { ok: true };

#[derive(Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
struct RulesView {
    profiles: Opaque<Vec<QualityProfile>>,
    default_profile: String,
    formats: Opaque<Vec<CustomFormat>>,
    sizes: Opaque<Sizes>,
    qualities: Opaque<Vec<Quality>>,
}

/// `GET /acquisition/rules`: every rule, and the quality vocabulary.
#[kroma::get("/acquisition/rules")]
async fn rules(ctx: Ctx, user: User) -> Result<RulesView> {
    require_any(&user, READERS)?;
    let host = Host::from(ctx);
    let book = run(move || load(&host)).await?;
    Ok(RulesView {
        profiles: Opaque(book.profiles),
        default_profile: book.default_profile,
        formats: Opaque(book.formats),
        sizes: Opaque(book.sizes),
        qualities: Opaque(Quality::ALL.to_vec()),
    })
}

#[kroma::put("/acquisition/profiles/{id}", requires = "settings.manage")]
async fn save_profile(ctx: Ctx, id: String, profile: Opaque<QualityProfile>) -> Result<Acknowledged> {
    let Opaque(profile) = profile;
    if profile.id != id || id.trim().is_empty() {
        return Err(bad("the profile id must match the address"));
    }
    profile.validate().map_err(bad)?;
    let host = Host::from(ctx);
    run(move || {
        load(&host)?;
        store::save_profile(host.store(), &profile, now_ms())
    })
    .await?;
    Ok(DONE)
}

#[kroma::delete("/acquisition/profiles/{id}", requires = "settings.manage")]
async fn delete_profile(ctx: Ctx, id: String) -> Result<Acknowledged> {
    let host = Host::from(ctx);
    let ok = run(move || {
        let book = load(&host)?;
        if book.default_profile == id {
            anyhow::bail!(
                "the default profile cannot be deleted; make another one the default first"
            );
        }
        store::delete_profile(host.store(), &id)
    })
    .await?;
    Ok(Acknowledged { ok })
}

#[derive(Deserialize, kroma::Wire)]
struct DefaultBody {
    id: String,
}

#[kroma::put("/acquisition/default-profile", requires = "settings.manage")]
async fn make_default(ctx: Ctx, body: DefaultBody) -> Result<Acknowledged> {
    let host = Host::from(ctx);
    run(move || {
        let book = load(&host)?;
        if !book.profiles.iter().any(|p| p.id == body.id) {
            anyhow::bail!("no profile is called {}", body.id);
        }
        set_default_profile(&host, &body.id)
    })
    .await?;
    Ok(DONE)
}

#[kroma::put("/acquisition/formats/{id}", requires = "settings.manage")]
async fn save_format(ctx: Ctx, id: String, format: Opaque<CustomFormat>) -> Result<Acknowledged> {
    let Opaque(format) = format;
    if format.id != id || id.trim().is_empty() || format.name.trim().is_empty() {
        return Err(bad("a format needs a name, and its id must match the address"));
    }
    FormatSet::compile(std::slice::from_ref(&format))
        .map_err(|e| bad(format!("{}: {}", e.format, e.reason)))?;
    let host = Host::from(ctx);
    run(move || {
        load(&host)?;
        store::save_format(host.store(), &format, now_ms())
    })
    .await?;
    Ok(DONE)
}

#[kroma::delete("/acquisition/formats/{id}", requires = "settings.manage")]
async fn delete_format(ctx: Ctx, id: String) -> Result<Acknowledged> {
    let host = Host::from(ctx);
    let ok = run(move || {
        load(&host)?;
        store::delete_format(host.store(), &id)
    })
    .await?;
    Ok(Acknowledged { ok })
}

#[kroma::put("/acquisition/sizes", requires = "settings.manage")]
async fn save_sizes(ctx: Ctx, sizes: Opaque<Sizes>) -> Result<Acknowledged> {
    let Opaque(sizes) = sizes;
    validate_sizes(&sizes).map_err(bad)?;
    let host = Host::from(ctx);
    run(move || {
        load(&host)?;
        store::save_sizes(host.store(), &sizes)
    })
    .await?;
    Ok(DONE)
}

fn validate_sizes(sizes: &Sizes) -> std::result::Result<(), String> {
    if sizes.movie_runtime == 0 || sizes.episode_runtime == 0 {
        return Err("a runtime must be at least one minute".into());
    }
    for limit in sizes.movie.iter().chain(&sizes.episode) {
        let max = limit.max.unwrap_or(f64::INFINITY);
        let preferred = limit.preferred.unwrap_or(limit.min);
        if limit.min < 0.0 || limit.min > max || preferred < limit.min || preferred > max {
            return Err(format!(
                "the limits for {} are out of order",
                limit.quality.id()
            ));
        }
    }
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TitleView {
    profile_id: String,
    profile_name: String,
    custom_profile: bool,
    cutoff_unmet: bool,
    files: Vec<JudgedFile>,
}

fn kind_of(raw: &str) -> Result<RequestKind> {
    RequestKind::parse(raw).ok_or_else(|| bad("unknown kind"))
}

/// `GET /acquisition/titles/:kind/:tmdbId`: the title's files, judged by its
/// profile, and whether it could still be upgraded.
async fn title(
    ctx: Ctx,
    user: User,
    Path((kind, tmdb_id)): Path<(String, u64)>,
) -> Result<Json<TitleView>> {
    require_any(&user, READERS)?;
    let kind = kind_of(&kind)?;
    let host = Host::from(ctx);
    let view = run(move || title_view(&host, kind, tmdb_id)).await?;
    Ok(Json(view))
}

fn title_view(host: &Host, kind: RequestKind, tmdb_id: u64) -> anyhow::Result<TitleView> {
    let book = load(host)?;
    let chosen = store::title_profile(host.store(), kind, tmdb_id)?;
    let profile = book.profile(chosen.as_deref());
    let original = original_language(host, kind, tmdb_id)?;
    let files = judge_title_files(host, kind, tmdb_id, &book.rules(profile), original.as_ref())?;
    let cutoff_unmet = held_units(&files)
        .into_iter()
        .any(|(season, episode)| unit_below_target(&files, season, episode, profile));
    Ok(TitleView {
        profile_id: profile.id.clone(),
        profile_name: profile.name.clone(),
        custom_profile: chosen.is_some(),
        cutoff_unmet,
        files,
    })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TitleProfileBody {
    #[serde(default)]
    profile_id: Option<String>,
}

async fn title_profile(
    ctx: Ctx,
    user: User,
    Path((kind, tmdb_id)): Path<(String, u64)>,
    Json(body): Json<TitleProfileBody>,
) -> Result<Json<Acknowledged>> {
    require_any(&user, READERS)?;
    let kind = kind_of(&kind)?;
    let host = Host::from(ctx);
    run(move || {
        let book = load(&host)?;
        if let Some(id) = body.profile_id.as_deref() {
            if !book.profiles.iter().any(|p| p.id == id) {
                anyhow::bail!("no profile is called {id}");
            }
        }
        store::set_title_profile(host.store(), kind, tmdb_id, body.profile_id.as_deref())
    })
    .await?;
    Ok(Json(DONE))
}

#[cfg(test)]
mod tests;
