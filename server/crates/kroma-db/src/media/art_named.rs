use anyhow::Result;

use crate::Pool;

const NAMING_PICTURES: [&str; 5] = [
    "SELECT metadata FROM items WHERE metadata IS NOT NULL",
    "SELECT metadata FROM shows WHERE metadata IS NOT NULL",
    "SELECT casts FROM season_meta",
    "SELECT json_quote(still_url) FROM episode_guide WHERE still_url IS NOT NULL",
    "SELECT data FROM translations",
];

/// Gives `each` the JSON of every title in turn, then of its seasons and its
/// translations: all that names the pictures a page shows of them.
pub fn each_naming_pictures(pool: &Pool, mut each: impl FnMut(&str)) -> Result<()> {
    let conn = pool.get()?;
    for sql in NAMING_PICTURES {
        let mut titles = conn.prepare(sql)?;
        let mut rows = titles.query([])?;
        while let Some(row) = rows.next()? {
            each(row.get_ref(0)?.as_str()?);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::each_naming_pictures;
    use crate::media::test_support::pool;

    const ROWS: &str = r#"
        INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t');
        INSERT INTO shows (id,library,title,added_at,metadata) VALUES ('s1','lib','Show','t','"show"');
        INSERT INTO items (id,kind,title,container,library,added_at,metadata)
            VALUES ('m1','movie','Film','mkv','lib','t','"film"'), ('m2','movie','New','mkv','lib','t',NULL);
        INSERT INTO season_meta (show_id,season,casts) VALUES ('s1',1,'"cast"');
        INSERT INTO episode_guide (show_id,season,episode,still_url)
            VALUES ('s1',1,2,'still'), ('s1',1,3,NULL);
        INSERT INTO translations (subject_kind,subject_id,lang,source,data,updated_at)
            VALUES ('show','s1','fr','tmdb','"french"',1);
    "#;

    #[test]
    fn every_row_that_names_a_picture_is_given_in_turn() {
        let p = pool();
        p.sql(ROWS);
        let mut given = Vec::new();

        each_naming_pictures(&p, |json| given.push(json.to_string())).unwrap();

        let named = ["film", "show", "cast", "still", "french"].map(|name| format!("\"{name}\""));
        assert_eq!(given, named);
    }
}
