use std::fs::{File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use super::super::test_support::{put_image, scoped_dir};
use super::{
    drop_copies, folder_of, left_alone, locked, pack_of, put_beside_others, read_picture,
    read_together, CHUNK, GAP, LARGEST_CUT, LARGEST_ORIGINAL, PACKS, PICTURES, PLACES,
};

const CUT: &str = "poster.webp.w320.jpg";
const WIDER: &str = "poster.webp.w480.jpg";

fn put_beside(data_dir: &Path, name: &str, picture: &str) -> PathBuf {
    let path = put_image(data_dir, name, picture);
    put_beside_others(data_dir, &path);
    path
}

fn read_with_no_file(data_dir: &Path, path: &Path) -> Option<String> {
    std::fs::remove_file(path).unwrap();
    let picture = read_picture(data_dir, path).ok()?;
    Some(String::from_utf8(picture).unwrap())
}

fn close(data_dir: &Path) {
    locked(&PACKS).remove(&folder_of(data_dir));
}

fn open(data_dir: &Path) {
    while pack_of(data_dir).is_none() {
        close(data_dir);
    }
}

fn start_again(data_dir: &Path) {
    close(data_dir);
    open(data_dir);
}

#[test]
fn a_picture_beside_the_others_is_read_without_its_own_file() {
    let dir = scoped_dir();
    let cut = put_beside(dir.path(), CUT, "three hundred");
    let wider = put_beside(dir.path(), WIDER, "four hundred and eighty");

    let first = read_with_no_file(dir.path(), &wider);
    start_again(dir.path());
    let after_a_start = read_with_no_file(dir.path(), &cut);

    assert_eq!(first.unwrap(), "four hundred and eighty");
    assert_eq!(after_a_start.unwrap(), "three hundred");
}

#[test]
fn a_picture_too_large_stays_in_its_own_file_and_is_not_tried_again() {
    let dir = scoped_dir();
    let at_most = |name: &str, bytes: usize| put_beside(dir.path(), name, &"x".repeat(bytes));
    let cuts = [LARGEST_CUT, LARGEST_CUT + 1].map(|n| at_most(&format!("{n}.webp.w960.jpg"), n));
    let originals =
        [LARGEST_ORIGINAL, LARGEST_ORIGINAL + 1].map(|n| at_most(&format!("{n}.webp"), n));

    let all = cuts.iter().chain(&originals).cloned().collect();
    let left = left_alone(dir.path(), all);
    let whole = read_picture(dir.path(), &cuts[1]).unwrap().len();
    let beside = [&cuts[0], &cuts[1], &originals[0], &originals[1]]
        .map(|path| read_with_no_file(dir.path(), path).is_some());

    assert!(left.is_empty());
    assert_eq!(whole, LARGEST_CUT + 1);
    assert_eq!(beside, [true, false, true, false]);
}

#[test]
fn a_picture_is_put_beside_the_others_once() {
    let dir = scoped_dir();
    let cut = put_beside(dir.path(), CUT, "first");
    put_beside(dir.path(), CUT, "second");

    let held = std::fs::read(folder_of(dir.path()).join(PICTURES)).unwrap();

    assert_eq!(held, b"first");
    assert_eq!(read_with_no_file(dir.path(), &cut).unwrap(), "first");
}

#[test]
fn a_picture_is_read_while_another_is_being_written_down() {
    let dir = scoped_dir();
    let cut = put_beside(dir.path(), CUT, "three hundred");
    let pack = pack_of(dir.path()).unwrap();

    let writing = locked(&pack.tail);
    let read = read_with_no_file(dir.path(), &cut);
    drop(writing);

    assert_eq!(read.unwrap(), "three hundred");
}

#[test]
fn the_ones_left_alone_are_named_once_each_in_their_order() {
    let dir = scoped_dir();
    let cut = put_beside(dir.path(), CUT, "three hundred");
    let [b, a] = ["b.webp", "a.webp"].map(|name| dir.path().join(name));

    let left = left_alone(dir.path(), vec![b.clone(), cut, a.clone(), b.clone()]);

    assert_eq!(left, [b, a]);
}

#[test]
fn neighbours_are_read_together_and_the_others_from_their_own_files() {
    let dir = scoped_dir();
    let near = usize::try_from(GAP).unwrap();
    let sizes = [CHUNK, 10, near + 1, 20, near, 30];
    let paths: Vec<PathBuf> = sizes
        .iter()
        .enumerate()
        .map(|(n, bytes)| {
            put_beside(
                dir.path(),
                &format!("{n}.webp.w320.jpg"),
                &"x".repeat(*bytes),
            )
        })
        .collect();
    let alone = put_image(dir.path(), "alone.webp", "seven b");
    let read = |files: &[&PathBuf]| {
        let files: Vec<PathBuf> = files.iter().map(|path| path.to_path_buf()).collect();
        read_together(dir.path(), &files, 2)
    };

    assert_eq!(
        read(&[&paths[1], &alone, &paths[0]]),
        (CHUNK + 10 + 7) as u64
    );
    assert_eq!(read(&[&paths[3], &paths[1]]), 30);
    assert_eq!(read(&[&paths[5], &paths[3]]), 50 + GAP);
    assert_eq!(read(&[&dir.path().join("gone.webp")]), 0);
}

#[test]
fn a_large_picture_is_read_ahead_from_its_own_file() {
    let dir = scoped_dir();
    let wide = "x".repeat(LARGEST_CUT + 1);
    let wide = put_beside(dir.path(), "wide.webp.w1280.jpg", &wide);

    let read = read_together(dir.path(), &[wide], 2);

    assert_eq!(read, LARGEST_CUT as u64 + 1);
}

#[test]
fn a_line_a_full_disk_cut_short_spoils_no_other() {
    let dir = scoped_dir();
    let cut = put_beside(dir.path(), CUT, "three hundred");
    close(dir.path());
    let places = folder_of(dir.path()).join(PLACES);
    let mut list = OpenOptions::new().append(true).open(places).unwrap();
    list.write_all(b"\n1").unwrap();
    open(dir.path());

    let wider = put_beside(dir.path(), WIDER, "four hundred and eighty");
    start_again(dir.path());

    let read = [&cut, &wider].map(|path| read_with_no_file(dir.path(), path).unwrap());
    assert_eq!(read, ["three hundred", "four hundred and eighty"]);
}

#[test]
fn a_file_shorter_than_its_list_says_starts_again_from_nothing() {
    let dir = scoped_dir();
    let cut = put_beside(dir.path(), CUT, "three hundred");
    close(dir.path());
    std::fs::write(folder_of(dir.path()).join(PICTURES), "three").unwrap();
    open(dir.path());

    let wider = put_beside(dir.path(), WIDER, "480");
    start_again(dir.path());

    let read = [&cut, &wider].map(|path| read_with_no_file(dir.path(), path));
    assert_eq!(read, [None, Some("480".to_string())]);
}

#[test]
fn a_file_another_server_writes_to_is_left_alone() {
    let dir = scoped_dir();
    let folder = folder_of(dir.path());
    std::fs::create_dir_all(&folder).unwrap();
    let theirs = File::create(folder.join(PICTURES)).unwrap();
    theirs.lock().unwrap();

    let cut = put_beside(dir.path(), CUT, "three hundred");
    let ahead = read_together(dir.path(), std::slice::from_ref(&cut), 2);

    assert_eq!(read_picture(dir.path(), &cut).unwrap(), b"three hundred");
    assert_eq!(ahead, 13);
    assert!(left_alone(dir.path(), vec![cut]).is_empty());
    assert_eq!(theirs.metadata().unwrap().len(), 0);
}

#[test]
fn copies_dropped_give_their_room_back_and_the_next_one_starts_again() {
    let dir = scoped_dir();
    let cut = put_beside(dir.path(), CUT, "three hundred");
    let list = std::fs::read(folder_of(dir.path()).join(PLACES)).unwrap();

    let freed = drop_copies(dir.path());
    let gone = !folder_of(dir.path()).exists();
    let wider = put_beside(dir.path(), WIDER, "480");

    assert_eq!(freed, (list.len() + "three hundred".len()) as u64);
    assert!(gone);
    assert_eq!(read_with_no_file(dir.path(), &cut), None);
    assert_eq!(read_with_no_file(dir.path(), &wider).unwrap(), "480");
}
