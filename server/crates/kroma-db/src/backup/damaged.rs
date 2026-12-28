use std::io::ErrorKind;
use std::path::Path;

use anyhow::{Context, Result};

use super::module_stores::MODULE_STORE;

/// The files the database of `module` is made of, each with its name, for a
/// backup that could not read its rows. Fails when the database cannot be read as
/// a file either.
pub fn module_files(data_dir: &Path, module: &str) -> Result<Vec<(String, Vec<u8>)>> {
    let folder = kroma_sqlite::module_databases_dir(data_dir, module);
    let database = std::fs::read(folder.join(MODULE_STORE))
        .with_context(|| format!("the database of {module} could not be read"))?;
    let mut files = vec![(MODULE_STORE.to_string(), database)];
    for journal in kroma_sqlite::JOURNALS {
        let name = format!("{MODULE_STORE}{journal}");
        match std::fs::read(folder.join(&name)) {
            Ok(bytes) => files.push((name, bytes)),
            Err(error) if error.kind() == ErrorKind::NotFound => {}
            Err(error) => return Err(error).with_context(|| format!("reading {name} of {module}")),
        }
    }
    Ok(files)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_damaged_database_is_read_as_it_is_with_its_journal() {
        let dir = kroma_testing::temp_dir("damaged");
        let folder = kroma_sqlite::module_databases_dir(dir.path(), "tv.kroma.broken");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("module.sqlite"), "broken").unwrap();
        std::fs::write(folder.join("module.sqlite-wal"), "late rows").unwrap();

        let files = module_files(dir.path(), "tv.kroma.broken").unwrap();

        let named = |name: &str, bytes: &str| (name.to_string(), bytes.as_bytes().to_vec());
        assert_eq!(
            files,
            [
                named("module.sqlite", "broken"),
                named("module.sqlite-wal", "late rows")
            ]
        );
    }

    #[test]
    fn a_database_that_is_not_even_a_file_names_its_module() {
        let dir = kroma_testing::temp_dir("damaged-folder");
        let folder = kroma_sqlite::module_databases_dir(dir.path(), "tv.kroma.broken");
        std::fs::create_dir_all(folder.join("module.sqlite")).unwrap();

        let refused = module_files(dir.path(), "tv.kroma.broken").unwrap_err();

        assert!(refused.to_string().contains("tv.kroma.broken"), "{refused}");
    }

    #[test]
    fn a_journal_that_cannot_be_read_fails_the_whole_reading() {
        let dir = kroma_testing::temp_dir("damaged-journal");
        let folder = kroma_sqlite::module_databases_dir(dir.path(), "tv.kroma.broken");
        std::fs::create_dir_all(folder.join("module.sqlite-wal")).unwrap();
        std::fs::write(folder.join("module.sqlite"), "broken").unwrap();

        let refused = module_files(dir.path(), "tv.kroma.broken").unwrap_err();

        assert!(refused.to_string().contains("-wal"), "{refused}");
    }
}
