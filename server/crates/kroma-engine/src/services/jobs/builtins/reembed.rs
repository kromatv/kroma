//! `recommendations.reembed` manual-only: re-embed every title from its **stored**
//! metadata with the active embedder after an embedder switch, without re-hitting
//! TMDB. The hourly `pipeline.embed` pass reconciles a dimension change too; this
//! does it at once.

use kroma_domain::build_doc;

use super::prelude::*;
use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::{Kind, MediaItem, Metadata, Show};
use crate::services::embeddings;

// The embedder is out-of-process: one round trip per chunk, not one per title.
const CHUNK: usize = 32;

pub(super) const SPEC: Builtin = Builtin {
    key: JobKey("recommendations.reembed"),
    category: Category::Recommendations,
    schedule: None,
    triggers: &[],
    run,
};

pub(super) fn run(ctx: &JobContext) -> Result<()> {
    let state = &ctx.state;
    let target = embeddings::dim(&state.embedder);
    let current = db::vector_dims(&state.db)?;
    let (items, shows) = db::index_snapshot(&state.db)?;
    let titles = titles(&items, &shows);
    let total = titles.len();
    ctx.info(format!(
        "re-embedding to dim {target} ({total} titles; skipping any already at {target})"
    ));
    let (kept, stale): (Vec<Title>, Vec<Title>) = titles
        .into_iter()
        .partition(|title| current.get(title.id) == Some(&target));
    let docs: Vec<Doc> = stale.iter().filter_map(Title::doc).collect();
    let (mut embedded, mut done) = (0, kept.len());
    for chunk in docs.chunks(CHUNK) {
        if ctx.cancelled() {
            ctx.warn("cancellation requested stopping");
            return Ok(());
        }
        embedded += embed_chunk(ctx, chunk, target);
        done += chunk.len();
        ctx.progress(done, total);
    }
    ctx.info(format!(
        "re-embedded {embedded} titles, skipped {} already at dim {target}",
        kept.len()
    ));
    state.vectors.refresh_if_stale(&state.db)?;
    state.events.publish(ServerEvent::LibraryUpdated);
    Ok(())
}

struct Title<'a> {
    id: &'a str,
    name: &'a str,
    year: Option<u32>,
    metadata: Option<&'a Metadata>,
}

struct Doc<'a> {
    id: &'a str,
    text: String,
}

impl<'a> Title<'a> {
    fn doc(&self) -> Option<Doc<'a>> {
        let metadata = self.metadata?;
        Some(Doc {
            id: self.id,
            text: build_doc(self.name, self.year, metadata),
        })
    }
}

fn titles<'a>(items: &'a [MediaItem], shows: &'a [Show]) -> Vec<Title<'a>> {
    let movies = items
        .iter()
        .filter(|item| !matches!(item.kind, Kind::Episode))
        .map(|movie| Title {
            id: &movie.id,
            name: &movie.title,
            year: movie.year,
            metadata: movie.metadata.as_ref(),
        });
    let shows = shows.iter().map(|show| Title {
        id: &show.id,
        name: &show.title,
        year: show.year,
        metadata: show.metadata.as_ref(),
    });
    movies.chain(shows).collect()
}

fn embed_chunk(ctx: &JobContext, chunk: &[Doc<'_>], target: usize) -> usize {
    let texts: Vec<String> = chunk.iter().map(|doc| doc.text.clone()).collect();
    let vectors = embeddings::embed_batch(&ctx.state.embedder, &texts);
    if vectors.len() < chunk.len() && target > 0 {
        ctx.warn(format!(
            "the embedder answered {} of {} titles",
            vectors.len(),
            chunk.len()
        ));
    }
    let stored = chunk.iter().zip(&vectors).filter(|(doc, vector)| {
        db::set_item_vector(&ctx.state.db, doc.id, vector)
            .inspect_err(|e| ctx.error(format!("{}: failed to store vector: {e}", doc.id)))
            .is_ok()
    });
    stored.count()
}

#[cfg(test)]
mod tests;
