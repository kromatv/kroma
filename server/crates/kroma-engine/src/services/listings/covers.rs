use crate::infra::metadata::year_of;
use crate::model::{MediaCard, Metadata, Show, SplashEntry, SplashSample};

struct Titled<'a> {
    id: &'a str,
    kind: &'static str,
    title: &'a str,
    year: Option<u32>,
    backdrop: &'a str,
    metadata: &'a Metadata,
}

impl<'a> Titled<'a> {
    fn of(
        kind: &'static str,
        (id, title, year): (&'a str, &'a str, Option<u32>),
        metadata: Option<&'a Metadata>,
    ) -> Option<Self> {
        let metadata = metadata?;
        Some(Self {
            id,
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

pub(super) fn drawn(
    movies: &[MediaCard],
    shows: &[Show],
    sample: SplashSample,
) -> Option<Vec<SplashEntry>> {
    let films = movies.iter().filter_map(|film| {
        let named = (film.id.as_str(), film.title.as_str(), film.year);
        Titled::of("movie", named, film.metadata.as_ref())
    });
    let series = shows.iter().filter_map(|show| {
        let named = (show.id.as_str(), show.title.as_str(), show.year);
        Titled::of("show", named, show.metadata.as_ref())
    });
    let titled: Vec<Titled> = films.chain(series).collect();
    if titled.len() < sample.count {
        return None;
    }
    let taken = sample.of(titled, |title| title.id);
    Some(taken.iter().map(Titled::cover).collect())
}

#[cfg(test)]
mod tests;
