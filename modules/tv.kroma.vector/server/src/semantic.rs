use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock, PoisonError};
use std::time::{Duration, Instant};

use kroma::host::run_blocking;
use kroma::tokio::runtime::Handle;
use kroma::tokio::task::JoinHandle;

use crate::candle::{MiniLmEmbedder, MINILM_DIMENSIONS, MINILM_RELEVANCE_FLOOR};
use crate::model::{self, Place};
use crate::{Embedder, LexicalEmbedder, LEXICAL_DIMENSIONS};

const RETRY_FETCH: Duration = Duration::from_secs(10 * 60);

pub(crate) struct Semantic {
    place: Place,
    lexical: LexicalEmbedder,
    minilm: OnceLock<MiniLmEmbedder>,
    unloadable: AtomicBool,
    next_fetch: Mutex<Option<Instant>>,
}

impl Semantic {
    pub(crate) fn new(place: Place) -> Self {
        Self {
            place,
            lexical: LexicalEmbedder::new(LEXICAL_DIMENSIONS),
            minilm: OnceLock::new(),
            unloadable: AtomicBool::new(false),
            next_fetch: Mutex::new(None),
        }
    }

    fn backend(&self) -> &dyn Embedder {
        if let Some(minilm) = self.minilm.get() {
            return minilm;
        }
        if model::present(&self.place.dir) {
            if let Some(minilm) = self.loaded() {
                return minilm;
            }
        } else {
            self.fetch_in_the_background();
        }
        &self.lexical
    }

    fn minilm_answers(&self) -> bool {
        if self.minilm.get().is_some() {
            return true;
        }
        if model::present(&self.place.dir) {
            return !self.unloadable.load(Ordering::Relaxed);
        }
        self.fetch_in_the_background();
        false
    }

    fn loaded(&self) -> Option<&MiniLmEmbedder> {
        if self.unloadable.load(Ordering::Relaxed) {
            return None;
        }
        match MiniLmEmbedder::load(&self.place.dir) {
            Ok(minilm) => Some(self.minilm.get_or_init(|| minilm)),
            Err(error) => {
                self.unloadable.store(true, Ordering::Relaxed);
                tracing::warn!(error = %format!("{error:#}"), "MiniLM did not load; embedding with the lexical backend");
                None
            }
        }
    }

    fn fetch_in_the_background(&self) -> Option<JoinHandle<()>> {
        let files = self.place.downloads?;
        let runtime = Handle::try_current().ok()?;
        let now = Instant::now();
        let mut next = self.next_fetch.lock().unwrap_or_else(PoisonError::into_inner);
        if next.is_some_and(|at| now < at) {
            return None;
        }
        *next = Some(now + RETRY_FETCH);
        let dir = self.place.dir.clone();
        Some(runtime.spawn(async move {
            tracing::info!(dir = %dir.display(), "downloading the MiniLM model; embedding with the lexical backend until it lands");
            match run_blocking(move || model::fetch(&dir, &files)).await {
                Ok(true) => tracing::info!("the MiniLM model is ready"),
                _ => tracing::warn!("the MiniLM model did not download; another try in ten minutes"),
            }
        }))
    }
}

impl Embedder for Semantic {
    fn dim(&self) -> usize {
        if self.minilm_answers() {
            MINILM_DIMENSIONS
        } else {
            self.lexical.dim()
        }
    }

    fn embed(&self, text: &str) -> Vec<f32> {
        self.backend().embed(text)
    }

    fn relevance_floor(&self) -> f32 {
        if self.minilm_answers() {
            MINILM_RELEVANCE_FLOOR
        } else {
            self.lexical.relevance_floor()
        }
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;
    use std::sync::Arc;

    use kroma::http::fake;
    use kroma::pinned::PinnedFile;
    use kroma::testing::{temp_dir, Received};
    use kroma::tokio::runtime::Builder;

    use super::*;
    use crate::tiny::{write_model, FILES};

    fn at(dir: &Path, downloads: Option<[PinnedFile<'static>; 3]>) -> Semantic {
        Semantic::new(Place {
            dir: dir.join("ml-minilm"),
            downloads,
        })
    }

    fn unheld() -> [PinnedFile<'static>; 3] {
        FILES.map(|name| PinnedFile { name, sha256: "0" })
    }

    fn asked(embedder: &Semantic) -> (usize, usize, f32) {
        let vector = embedder.embed("a heist film");
        (vector.len(), embedder.dim(), embedder.relevance_floor())
    }

    #[test]
    fn answers_with_the_lexical_backend_while_no_model_is_on_disk() {
        let data = temp_dir("vector-semantic");

        let (long, dim, floor) = asked(&at(data.path(), None));

        assert_eq!((long, dim), (LEXICAL_DIMENSIONS, LEXICAL_DIMENSIONS));
        assert!(floor < MINILM_RELEVANCE_FLOOR);
    }

    #[test]
    fn answers_with_the_model_on_disk_and_loads_it_once() {
        let data = temp_dir("vector-semantic");
        let embedder = at(data.path(), None);
        write_model(&embedder.place.dir);
        let model = (MINILM_DIMENSIONS, MINILM_DIMENSIONS, MINILM_RELEVANCE_FLOOR);

        let first = asked(&embedder);
        std::fs::remove_dir_all(&embedder.place.dir).unwrap();
        let without_the_files = asked(&embedder);

        assert_eq!([first, without_the_files], [model; 2]);
    }

    #[test]
    fn keeps_the_lexical_backend_when_the_model_on_disk_does_not_load() {
        let data = temp_dir("vector-semantic");
        let embedder = at(data.path(), None);
        std::fs::create_dir_all(&embedder.place.dir).unwrap();
        for name in FILES {
            std::fs::write(embedder.place.dir.join(name), "not a model").unwrap();
        }

        let told_before_loading = (embedder.dim(), embedder.relevance_floor());
        let vectors = [embedder.embed("a heist"), embedder.embed("a film")];

        assert_eq!(
            told_before_loading,
            (MINILM_DIMENSIONS, MINILM_RELEVANCE_FLOOR)
        );
        assert_eq!(vectors.map(|v| v.len()), [LEXICAL_DIMENSIONS; 2]);
        assert_eq!(embedder.dim(), LEXICAL_DIMENSIONS);
    }

    #[test]
    fn the_model_is_downloaded_once_asked_for_and_answers_once_it_landed() {
        let elsewhere = temp_dir("vector-published");
        write_model(elsewhere.path());
        let published = FILES.map(|name| std::fs::read(elsewhere.path().join(name)).unwrap());
        let pinned = FILES.map(|name| PinnedFile {
            name,
            sha256: String::leak(
                kroma::primitives::sha256_file(&elsewhere.path().join(name)).unwrap(),
            ),
        });
        let answer = move |call: &Received| {
            let asked = FILES.iter().position(|name| call.path().ends_with(name));
            (200, published[asked.unwrap()].clone()).into()
        };
        fake::serve("https://huggingface.co", Arc::new(answer));
        let data = temp_dir("vector-semantic");
        let [embedder, spoiled] = [("good", pinned), ("bad", unheld())]
            .map(|(name, files)| at(&data.path().join(name), Some(files)));
        let runtime = Builder::new_current_thread().build().unwrap();

        let tries = [&embedder, &spoiled, &embedder]
            .map(|asked| runtime.block_on(async { asked.fetch_in_the_background() }));
        let before = embedder.dim();
        let started = tries.map(|tried| tried.map(|landing| runtime.block_on(landing).is_ok()));

        assert_eq!(started, [Some(true), Some(true), None]);
        assert_eq!(before, LEXICAL_DIMENSIONS);
        assert_eq!(asked(&embedder).0, MINILM_DIMENSIONS);
        assert_eq!(asked(&spoiled).0, LEXICAL_DIMENSIONS);
    }

    #[test]
    fn starts_no_download_outside_a_runtime() {
        let data = temp_dir("vector-semantic");
        let embedder = at(data.path(), Some(unheld()));

        assert!(embedder.fetch_in_the_background().is_none());
        assert!(embedder.next_fetch.lock().unwrap().is_none());
    }
}
