use kroma::prelude::*;
use kroma::Host;

use crate::admin::{definition_store, fetch_catalog_if_empty};
use crate::{
    Definition, IndexerDefinitionDetailView, IndexerDefinitionSettingView, IndexerDefinitionView,
    IndexerDefinitionsView, SettingOption,
};

#[kroma::get("/indexers/definitions", requires = "settings.manage")]
pub async fn definitions(ctx: Ctx) -> Result<IndexerDefinitionsView> {
    let host = Host::from(ctx);
    kroma::blocking(move || {
        fetch_catalog_if_empty(&host);
        let store = definition_store(&host);
        let record = store.record();
        let definitions = store.list().unwrap_or_default().into_iter();
        Ok(IndexerDefinitionsView {
            definitions: definitions
                .map(|meta| IndexerDefinitionView {
                    id: meta.id,
                    name: meta.name,
                    kind: meta.kind,
                    description: meta.description,
                    links: meta.links,
                    language: meta.language,
                })
                .collect(),
            synced: store.is_populated(),
            synced_at: record.synced_at_ms,
            failed_at: record.failure.as_ref().and(record.attempted_at_ms),
            failure: record.failure,
        })
    })
    .await
}

#[kroma::get("/indexers/definitions/{id}", requires = "settings.manage")]
pub async fn definition(ctx: Ctx, id: String) -> Result<IndexerDefinitionDetailView> {
    let host = Host::from(ctx);
    kroma::blocking(move || {
        definition_store(&host)
            .load(&id)
            .map(|def| detail(&def))
            .map_err(|_| Error::not_found("unknown definition"))
    })
    .await
}

fn detail(def: &Definition) -> IndexerDefinitionDetailView {
    IndexerDefinitionDetailView {
        id: def.id.clone(),
        name: def.name.clone(),
        kind: def.kind.clone(),
        description: def.description.clone(),
        links: def.links.clone(),
        settings: def
            .settings
            .iter()
            .map(|s| IndexerDefinitionSettingView {
                name: s.name.clone(),
                kind: s.kind.clone(),
                label: s.label.clone().unwrap_or_else(|| s.name.clone()),
                default: s.default.clone(),
                options: s
                    .options
                    .iter()
                    .map(|(value, label)| SettingOption {
                        value: value.clone(),
                        label: label.clone(),
                    })
                    .collect(),
            })
            .collect(),
    }
}
