use std::path::{Path, PathBuf};
use std::{env, fs};

fn main() {
    let pictures = Path::new(&env::var("CARGO_MANIFEST_DIR").unwrap()).join("pictures");
    println!("cargo::rerun-if-changed={}", pictures.display());

    let mut paths: Vec<PathBuf> = fs::read_dir(&pictures)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .collect();
    paths.sort();

    let listed: String = paths.iter().map(|path| listing(path)).collect();
    let out = Path::new(&env::var("OUT_DIR").unwrap()).join("pictures.rs");
    fs::write(out, format!("&[\n{listed}]\n")).unwrap();
}

fn listing(path: &Path) -> String {
    let name = path.file_name().unwrap().to_string_lossy();
    format!("    ({name:?}, include_bytes!({path:?})),\n")
}
