use std::collections::HashMap;
use std::fs::{File, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use kroma_media::tmp_file::{finalize, unique_tmp};

use super::{cut_format, images_dir, locked, made_as, Key, SizedRendition};

const LIST: &str = "image-renditions.list";
const MASTER: &str = "master";
const GONE: &str = "gone";

static WRITING: Mutex<()> = Mutex::new(());

pub(super) fn read(data_dir: &Path) -> Option<HashMap<Key, SizedRendition>> {
    let _writing = locked(&WRITING);
    let list = File::open(list_path(data_dir)).ok()?;
    let images = images_dir(data_dir);
    let lines: Vec<String> = BufReader::new(list).lines().map_while(Result::ok).collect();
    let mut kept = HashMap::new();
    for (key, sized) in lines.iter().filter_map(|line| parsed(&images, line)) {
        match sized {
            Some(sized) => kept.insert(key, sized),
            None => kept.remove(&key),
        };
    }
    if lines.len() != kept.len() {
        write_down(data_dir, &kept);
    }
    Some(kept)
}

pub(super) fn write(
    data_dir: &Path,
    kept: HashMap<Key, SizedRendition>,
) -> HashMap<Key, SizedRendition> {
    let _writing = locked(&WRITING);
    write_down(data_dir, &kept);
    kept
}

pub(super) fn append(data_dir: &Path, key: &Key, sized: Option<&SizedRendition>) {
    let Some(line) = line(key, sized) else {
        return;
    };
    let _writing = locked(&WRITING);
    let list = OpenOptions::new().append(true).open(list_path(data_dir));
    let _ = list.and_then(|mut list| list.write_all(line.as_bytes()));
}

fn list_path(data_dir: &Path) -> PathBuf {
    data_dir.join(LIST)
}

fn write_down(data_dir: &Path, kept: &HashMap<Key, SizedRendition>) {
    let path = list_path(data_dir);
    let tmp = unique_tmp(&path);
    let lines: String = kept
        .iter()
        .filter_map(|(key, sized)| line(key, Some(sized)))
        .collect();
    if std::fs::write(&tmp, lines).is_ok() {
        finalize(&tmp, &path);
    } else {
        let _ = std::fs::remove_file(&tmp);
    }
}

fn line((src, width): &Key, sized: Option<&SizedRendition>) -> Option<String> {
    let name = src.file_name()?.to_str()?;
    let answer = match sized {
        None => GONE,
        Some(SizedRendition::Master) => MASTER,
        Some(SizedRendition::Made(path, _)) => path.extension()?.to_str()?,
        Some(SizedRendition::Unmade) => return None,
    };
    Some(format!("{name} {width} {answer}\n"))
}

fn parsed(images: &Path, line: &str) -> Option<(Key, Option<SizedRendition>)> {
    let mut words = line.split(' ');
    let name = words.next()?;
    let key = (images.join(name), words.next()?.parse().ok()?);
    match words.next()? {
        GONE => Some((key, None)),
        MASTER => Some((key, Some(SizedRendition::Master))),
        cut => {
            let (key, made) = made_as((key, cut_format(cut)?));
            Some((key, Some(made)))
        }
    }
}

#[cfg(test)]
mod tests;
