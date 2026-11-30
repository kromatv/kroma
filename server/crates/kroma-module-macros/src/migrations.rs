use std::path::{Path, PathBuf};

use proc_macro::{Delimiter, Group, TokenStream, TokenTree};
use sha2::{Digest, Sha256};

use crate::compile_error;

pub(crate) const LOCK: &str = "migrations.lock";
const REBUILDS: &str = "-- kroma: rebuilds";

struct File {
    number: usize,
    stem: String,
    path: PathBuf,
}

pub(crate) fn tokens(krate: TokenStream, manifest_dir: Option<String>) -> TokenStream {
    let expanded = expansion(manifest_dir).map(|body| block(krate, &body));
    expanded.unwrap_or_else(|message| {
        compile_error(&message)
            .parse()
            .expect("a compile_error! call")
    })
}

fn block(krate: TokenStream, body: &str) -> TokenStream {
    let mut block: TokenStream = "#[allow(unused_imports)] use".parse().expect("a use item");
    block.extend(krate);
    block.extend(
        body.parse::<TokenStream>()
            .expect("migrations!(): a valid expansion"),
    );
    TokenTree::Group(Group::new(Delimiter::Brace, block)).into()
}

pub(crate) fn expansion(manifest_dir: Option<String>) -> Result<String, String> {
    let dir = folder(manifest_dir)?;
    let files = numbered(&dir)?;
    verify_lock(&dir, files.len() + 1)?;
    Ok(render(&dir, &files))
}

/// The sha256 a `migrations.lock` line holds for a file, over its text with
/// Windows line endings read as Unix ones.
pub(crate) fn digest(bytes: &[u8]) -> String {
    let text = String::from_utf8_lossy(bytes).replace("\r\n", "\n");
    Sha256::digest(text.as_bytes())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn folder(manifest_dir: Option<String>) -> Result<PathBuf, String> {
    let manifest_dir = manifest_dir.ok_or("migrations!(): CARGO_MANIFEST_DIR is not set")?;
    let root = Path::new(&manifest_dir)
        .parent()
        .ok_or("migrations!(): the server crate has no parent dir")?;
    let dir = root.join("migrations");
    if dir.is_dir() {
        Ok(dir)
    } else {
        Err(format!(
            "migrations!(): no migrations/ folder at {}; its first file, 0001_<name>.sql, creates the database",
            dir.display()
        ))
    }
}

fn numbered(dir: &Path) -> Result<Vec<File>, String> {
    let entries =
        std::fs::read_dir(dir).map_err(|e| format!("migrations!(): {}: {e}", dir.display()))?;
    let mut files = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "sql"))
        .map(file)
        .collect::<Result<Vec<_>, _>>()?;
    files.sort_by_key(|file| file.number);
    if files.is_empty() {
        return Err(format!(
            "migrations!(): {} holds no .sql file; the first, 0001_<name>.sql, creates the database",
            dir.display()
        ));
    }
    in_sequence(&files)?;
    Ok(files)
}

fn file(path: PathBuf) -> Result<File, String> {
    let stem = path
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    let number = stem
        .split_once('_')
        .filter(|(digits, name)| !name.is_empty() && digits.bytes().all(|b| b.is_ascii_digit()))
        .and_then(|(digits, _)| digits.parse().ok());
    match number {
        Some(number) => Ok(File { number, stem, path }),
        None => Err(format!(
            "migrations!(): {stem}.sql is not named <number>_<name>.sql, such as 0002_add_notes.sql"
        )),
    }
}

fn in_sequence(files: &[File]) -> Result<(), String> {
    for (at, file) in files.iter().enumerate() {
        let expected = at + 1;
        if file.number < expected {
            return Err(format!(
                "migrations!(): two files are numbered {:04}; give {}.sql the next free number",
                file.number, file.stem
            ));
        }
        if file.number > expected {
            return Err(format!(
                "migrations!(): {}.sql comes after a gap; migrations are numbered one after another, so it is {expected:04}",
                file.stem
            ));
        }
    }
    Ok(())
}

fn verify_lock(dir: &Path, next: usize) -> Result<(), String> {
    let Ok(lock) = std::fs::read_to_string(dir.join(LOCK)) else {
        return Ok(());
    };
    for (hash, name) in lock.lines().filter_map(|line| line.split_once("  ")) {
        let Ok(bytes) = std::fs::read(dir.join(name)) else {
            return Err(format!(
                "migrations!(): migrations/{name} is locked in {LOCK} but is gone. A migration that \
                 shipped is never removed: an installed database already ran it. Undo what it did \
                 in a new file, {next:04}_<name>.sql, and lock it with `kroma check --fix`"
            ));
        };
        if digest(&bytes) != hash {
            return Err(format!(
                "migrations!(): migrations/{name} changed after {LOCK} locked it. A migration that \
                 shipped is never edited: an installed database already ran it and never runs it \
                 again. Put the change in a new file, {next:04}_<name>.sql, and lock it with \
                 `kroma check --fix`. If {name} never shipped, drop its line from {LOCK} first"
            ));
        }
    }
    Ok(())
}

fn render(dir: &Path, files: &[File]) -> String {
    let lock = dir.join(LOCK);
    let tracked = if lock.exists() {
        format!(
            "const _: &[u8] = include_bytes!({:?});",
            lock.to_string_lossy()
        )
    } else {
        String::new()
    };
    let (baseline, steps) = files
        .split_first()
        .expect("numbered() refuses an empty folder");
    let steps: Vec<String> = steps.iter().map(step).collect();
    format!(
        "::db::{{Migrations, Run, Step}}; {tracked} Migrations {{ baseline: include_str!({:?}), steps: &[{}] }}",
        baseline.path.to_string_lossy(),
        steps.join(", ")
    )
}

fn step(file: &File) -> String {
    format!(
        "Step {{ name: {:?}, run: Run::Sql(include_str!({:?})), rebuilds: {} }}",
        file.stem,
        file.path.to_string_lossy(),
        rebuilds(&file.path)
    )
}

fn rebuilds(path: &Path) -> bool {
    std::fs::read_to_string(path).is_ok_and(|sql| {
        sql.lines()
            .next()
            .is_some_and(|line| line.trim() == REBUILDS)
    })
}

#[cfg(test)]
mod tests;
