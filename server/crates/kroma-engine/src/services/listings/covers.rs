use kroma_primitives::random_u32;

use crate::infra::metadata::year_of;
use crate::model::{MediaCard, Metadata, Show, SplashEntry};

struct Titled<'a> {
    kind: &'static str,
    title: &'a str,
    year: Option<u32>,
    backdrop: &'a str,
    metadata: &'a Metadata,
}

impl<'a> Titled<'a> {
    fn of(
        kind: &'static str,
        (title, year): (&'a str, Option<u32>),
        metadata: Option<&'a Metadata>,
    ) -> Option<Self> {
        let metadata = metadata?;
        Some(Self {
            kind,
            title,
            year,
            backdrop: metadata.backdrop_url.as_deref()?,
            metadata,
        })
    }

    fn cover(&self) -> SplashEntry {
        let released = self.metadata.release_date.as_deref();
        SplashEntry {
            kind: self.kind.to_string(),
            title: self.title.to_string(),
            year: self.year.or_else(|| year_of(released)),
            backdrop_url: self.backdrop.to_string(),
            rating: self.metadata.rating.map(f64::from),
            poster_url: self.metadata.poster_url.clone(),
            trending: false,
        }
    }
}

pub(super) fn drawn(movies: &[MediaCard], shows: &[Show], count: usize) -> Option<Vec<SplashEntry>> {
    let films = movies.iter().filter_map(|film| {
        Titled::of("movie", (&film.title, film.year), film.metadata.as_ref())
    });
    let series = shows.iter().filter_map(|show| {
        Titled::of("show", (&show.title, show.year), show.metadata.as_ref())
    });
    let mut titled: Vec<Titled> = films.chain(series).collect();
    if titled.len() < count {
        return None;
    }
    let mut draw = || titled.swap_remove(random_u32() as usize % titled.len());
    Some((0..count).map(|_| draw().cover()).collect())
}

#[cfg(test)]
mod tests;
