//! When each member of the cast is on screen in each file.

use kroma_domain::PersonSeen;

use crate::{Pool, Result, params};

/// Keeps `people` as the ones seen in `file_id`, in place of those kept before. An
/// empty list is kept too: it says the pictures of the file were looked at.
pub fn set_file_cast(pool: &Pool, file_id: &str, people: &[PersonSeen]) -> Result<()> {
    let json = serde_json::to_string(people)?;
    pool.write(
        "INSERT OR REPLACE INTO file_cast (file_id, people) VALUES (?1, ?2)",
        params![file_id, json],
    )
}

/// The ones seen in `file_id`, or `None` when nobody looked at its pictures. A row
/// that no longer parses reads as `None` too.
pub fn file_cast(pool: &Pool, file_id: &str) -> Result<Option<Vec<PersonSeen>>> {
    let json: Option<String> = pool.optional_value(
        "SELECT people FROM file_cast WHERE file_id = ?1",
        params![file_id],
    )?;
    Ok(json.and_then(|json| serde_json::from_str(&json).ok()))
}

#[cfg(test)]
mod tests {
    use kroma_domain::Stretch;

    use super::*;
    use crate::testing::temp_pool;

    const FILMS: &str = "
        INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t');
        INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m','movie','M','mkv','lib','t');
        INSERT INTO files (id,item_id,abs_path) VALUES ('seen','m','/x/m.mkv');
        INSERT INTO files (id,item_id,abs_path) VALUES ('waiting','m','/x/n.mkv');";

    fn person(name: &str) -> PersonSeen {
        PersonSeen {
            name: name.into(),
            tmdb_id: Some(2638),
            seen: vec![Stretch {
                start_ms: 1_000,
                end_ms: 9_000,
            }],
        }
    }

    #[test]
    fn the_last_people_seen_take_the_place_of_those_before_until_the_file_goes() {
        let pool = temp_pool("file-cast");
        pool.sql(FILMS);
        set_file_cast(&pool, "seen", &[]).unwrap();
        let nobody = file_cast(&pool, "seen").unwrap();

        set_file_cast(&pool, "seen", &[person("Cary Grant")]).unwrap();

        let (seen, waiting) = (file_cast(&pool, "seen").unwrap(), file_cast(&pool, "waiting").unwrap());
        pool.sql("DELETE FROM files WHERE id = 'seen'");
        assert_eq!((nobody, waiting), (Some(Vec::new()), None));
        assert_eq!(seen, Some(vec![person("Cary Grant")]));
        assert_eq!(file_cast(&pool, "seen").unwrap(), None);
    }
}
