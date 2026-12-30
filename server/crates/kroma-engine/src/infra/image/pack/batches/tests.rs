use std::path::Path;

use super::super::super::images_dir;
use super::super::super::test_support::{put_image, scoped_dir};
use super::super::{drop_copies, put_beside_others, GAP, LARGEST_CUT, LARGEST_ORIGINAL};
use super::batches_within;

const CUT: &str = "poster.webp.w320.jpg";
const WIDER: &str = "poster.webp.w480.jpg";
const ORIGINAL: &str = "portrait.webp";

fn put(data_dir: &Path, name: &str, bytes: usize) {
    let path = put_image(data_dir, name, &"x".repeat(bytes));
    put_beside_others(data_dir, &path);
}

fn fetched(data_dir: &Path, room: u64, each: usize) -> Vec<u64> {
    let batches = batches_within(data_dir, room, each);
    batches.iter().map(|batch| batch.fetch(data_dir)).collect()
}

#[test]
fn the_pictures_cut_to_a_width_come_before_the_originals_when_room_is_short() {
    let dir = scoped_dir();
    put(dir.path(), ORIGINAL, 100);
    put(dir.path(), CUT, 20);
    put(dir.path(), WIDER, 3);

    let room_for = [19, 20, 22, 23, 122, 123].map(|room| fetched(dir.path(), room, 9));

    let nothing: Vec<u64> = Vec::new();
    assert_eq!(
        room_for,
        [nothing, vec![20], vec![20], vec![23], vec![23], vec![123]]
    );
}

#[test]
fn a_batch_holds_as_many_pictures_as_asked_in_the_order_they_lie_in() {
    let dir = scoped_dir();
    put(dir.path(), ORIGINAL, 100);
    put(dir.path(), CUT, 20);
    put(dir.path(), WIDER, 3);

    assert_eq!(fetched(dir.path(), 1_000, 2), [120, 3]);
    assert_eq!(fetched(dir.path(), 1_000, 0), [100, 20, 3]);
}

#[test]
fn pictures_far_from_each_other_leave_what_lies_between_on_the_disk() {
    let dir = scoped_dir();
    let far = usize::try_from(GAP).unwrap() + 1;
    put(dir.path(), CUT, 20);
    put(dir.path(), "wide.webp.w960.jpg", far);
    put(dir.path(), WIDER, 3);
    put(dir.path(), ORIGINAL, 1);

    let batches = batches_within(dir.path(), 1_000_000, 9);
    let mut some = batches.into_iter().next().unwrap();
    some.0.remove(1);

    assert_eq!(some.fetch(dir.path()), 24);
}

#[test]
fn a_picture_too_large_to_lie_beside_the_others_is_in_no_batch() {
    let dir = scoped_dir();
    put(dir.path(), "wide.webp.w1280.jpg", LARGEST_CUT + 1);
    put(dir.path(), ORIGINAL, LARGEST_ORIGINAL + 1);

    assert!(batches_within(dir.path(), u64::MAX, 9).is_empty());
}

#[test]
fn a_folder_that_can_keep_no_such_file_has_no_batch_and_a_batch_gives_nothing_there() {
    let (dir, refused) = (scoped_dir(), scoped_dir());
    put(dir.path(), CUT, 20);
    std::fs::write(images_dir(refused.path()), b"a file in its place").unwrap();

    let batches = batches_within(dir.path(), 1_000, 9);

    assert_eq!(batches[0].fetch(refused.path()), 0);
    assert!(batches_within(refused.path(), 1_000, 9).is_empty());
}

#[test]
fn a_batch_whose_file_was_emptied_since_gives_nothing() {
    let dir = scoped_dir();
    put(dir.path(), CUT, 20);
    let batches = batches_within(dir.path(), 1_000, 9);

    drop_copies(dir.path());

    assert_eq!(batches[0].fetch(dir.path()), 0);
}

#[cfg(target_os = "linux")]
mod in_memory {
    use std::fs::File;
    use std::io::IoSliceMut;
    use std::time::Duration;

    use rustix::fs::{fadvise, Advice};
    use rustix::io::{preadv2, Errno, ReadWriteFlags};

    use super::super::super::{folder_of, PICTURES};
    use super::*;

    const FOR_THE_DISK: Duration = Duration::from_millis(200);

    fn is_read_from_memory(file: &File, at: u64) -> bool {
        let mut byte = [0];
        let into = &mut [IoSliceMut::new(&mut byte)];
        preadv2(file, into, at, ReadWriteFlags::NOWAIT) != Err(Errno::AGAIN)
    }

    #[test]
    fn a_batch_fetched_is_in_memory_from_its_first_picture_on() {
        let dir = scoped_dir();
        put(dir.path(), CUT, LARGEST_CUT);
        put(dir.path(), WIDER, LARGEST_CUT);
        put(dir.path(), "wide.webp.w960.jpg", LARGEST_CUT);
        let pictures = File::open(folder_of(dir.path()).join(PICTURES)).unwrap();
        pictures.sync_all().unwrap();
        fadvise(&pictures, 0, None, Advice::DontNeed).unwrap();

        let fetched = fetched(dir.path(), u64::MAX, 9);
        std::thread::sleep(FOR_THE_DISK);

        assert_eq!(fetched, [3 * LARGEST_CUT as u64]);
        assert!(is_read_from_memory(&pictures, 0));
    }
}
