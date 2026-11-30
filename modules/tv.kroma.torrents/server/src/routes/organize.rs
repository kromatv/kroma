//! `/organize/*` file naming templates + the library rename tool.
//! Gated on `library.manage` (it moves library files). The naming templates
//! are stored as settings; this exposes them with a live sample and drives the
//! preview + apply of a bulk rename.

use std::collections::BTreeMap;

use kroma::prelude::*;
use kroma::Host;
use serde_json::{json, Value};

use crate::dtos::{NamingTemplatesView, NamingView, OrganizePlan, OrganizeResult, SampleNames};
use crate::organize::{
    self,
    naming::{Casing, NamingTemplates},
};

fn view_of(tpl: &NamingTemplates) -> NamingTemplatesView {
    NamingTemplatesView {
        movie_folder: tpl.movie_folder.clone(),
        movie_file: tpl.movie_file.clone(),
        series_folder: tpl.series_folder.clone(),
        season_folder: tpl.season_folder.clone(),
        episode_file: tpl.episode_file.clone(),
        case: tpl.case.as_key().to_string(),
    }
}

fn templates_of(body: &NamingTemplatesView) -> NamingTemplates {
    NamingTemplates {
        movie_folder: body.movie_folder.clone(),
        movie_file: body.movie_file.clone(),
        series_folder: body.series_folder.clone(),
        season_folder: body.season_folder.clone(),
        episode_file: body.episode_file.clone(),
        case: Casing::from_key(&body.case),
    }
}

/// `GET /organize/naming` current templates + a sample.
#[kroma::get("/organize/naming", requires = "library.manage")]
pub async fn naming(ctx: Ctx) -> Result<NamingView> {
    let tpl = NamingTemplates::read(|k, d| ctx.setting_str(k, d));
    Ok(NamingView {
        templates: view_of(&tpl),
        sample: organize::sample(&tpl),
    })
}

/// `POST /organize/sample` render the sample for the given (unsaved)
/// templates, for the live preview as the admin types.
#[kroma::post("/organize/sample", requires = "library.manage")]
pub async fn sample(body: NamingTemplatesView) -> Result<SampleNames> {
    Ok(organize::sample(&templates_of(&body)))
}

/// `PUT /organize/naming` persist the templates.
#[kroma::put("/organize/naming", requires = "library.manage")]
pub async fn save_naming(ctx: Ctx, body: NamingTemplatesView) -> Result {
    let mut patch: BTreeMap<String, Value> = BTreeMap::new();
    patch.insert("namingMovieFolder".into(), json!(body.movie_folder.trim()));
    patch.insert("namingMovieFile".into(), json!(body.movie_file.trim()));
    patch.insert(
        "namingSeriesFolder".into(),
        json!(body.series_folder.trim()),
    );
    patch.insert(
        "namingSeasonFolder".into(),
        json!(body.season_folder.trim()),
    );
    patch.insert("namingEpisodeFile".into(), json!(body.episode_file.trim()));
    patch.insert(
        "namingCase".into(),
        json!(Casing::from_key(&body.case).as_key()),
    );
    ctx.set_settings(patch);
    Ok(())
}

/// `GET /organize/preview` the non-destructive rename plan.
#[kroma::get("/organize/preview", requires = "library.manage")]
pub async fn preview(ctx: Ctx) -> Result<OrganizePlan> {
    let host = Host::from(ctx);
    kroma::blocking(move || Ok(organize::plan(&host)?)).await
}

/// `POST /organize/apply` execute the rename (destructive).
#[kroma::post("/organize/apply", requires = "library.manage")]
pub async fn apply(ctx: Ctx) -> Result<OrganizeResult> {
    let host = Host::from(ctx);
    kroma::blocking(move || {
        organize::apply(&host, &|line| tracing::info!(target: "organize", "{line}"))
            .map_err(|e| Error::bad_request(format!("{e:#}")))
    })
    .await
}
