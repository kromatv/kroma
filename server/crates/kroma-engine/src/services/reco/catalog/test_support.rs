use crate::db::TitleFacts;

pub fn film(id: &str, genres: &[u32], cast: &[&str], director: &str) -> TitleFacts {
    TitleFacts {
        id: id.into(),
        library: "lib".into(),
        year: Some(2010),
        genre_ids: genres.to_vec(),
        cast: cast.iter().map(ToString::to_string).collect(),
        directors: if director.is_empty() {
            Vec::new()
        } else {
            vec![director.to_string()]
        },
        has_backdrop: true,
        has_overview: true,
        ..TitleFacts::default()
    }
}

pub fn series(id: &str, genres: &[u32]) -> TitleFacts {
    TitleFacts {
        show: true,
        episodes: 10,
        ..film(id, genres, &[], "")
    }
}
