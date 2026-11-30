mod check;
mod expr;
mod file;
mod json;
mod methods;
mod names;
mod shapes;
mod types;

use std::path::{Path, PathBuf};

use crate::field::compile_error;

pub(crate) fn expansion_at(manifest_dir: Option<String>, input: &str) -> String {
    let Some(name) = definer(input) else {
        return compile_error(
            "contract!(): name the definer as a string: contract!(\"tv.kroma.torrents\")",
        );
    };
    let Some(manifest_dir) = manifest_dir else {
        return compile_error("contract!(): CARGO_MANIFEST_DIR is not set");
    };
    let Some((path, json)) = lookup(Path::new(&manifest_dir), name) else {
        return compile_error(&format!(
            "contract!(): no points/{name}.json in {manifest_dir} or its parent"
        ));
    };
    format!(
        "const _: &str = include_str!({:?});\n{}",
        path.to_string_lossy(),
        expansion(&json, name)
    )
}

pub(crate) fn expansion(json: &str, name: &str) -> String {
    match generate(json, name) {
        Ok(code) => code,
        Err(problem) => compile_error(&format!("contract!(\"{name}\"): {problem}")),
    }
}

fn generate(json: &str, name: &str) -> Result<String, String> {
    let contract = file::parse(json)?;
    check::contract(&contract, name)?;
    let types = contract.types.iter().map(types::emit);
    let points = contract
        .points
        .iter()
        .map(|point| methods::emit(point, &contract.definer));
    Ok(types.chain(points).collect())
}

fn definer(input: &str) -> Option<&str> {
    let name = input.trim().strip_prefix('"')?.strip_suffix('"')?;
    let allowed = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '.' || c == '-';
    let valid = name.starts_with(|c: char| c.is_ascii_lowercase()) && name.chars().all(allowed);
    valid.then_some(name)
}

fn lookup(manifest_dir: &Path, name: &str) -> Option<(PathBuf, String)> {
    [
        manifest_dir.join("points"),
        manifest_dir.join("..").join("points"),
    ]
    .into_iter()
    .map(|dir| dir.join(format!("{name}.json")))
    .find_map(|path| std::fs::read_to_string(&path).ok().map(|json| (path, json)))
}

#[cfg(test)]
mod tests;
