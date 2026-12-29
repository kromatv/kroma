use super::super::boxes::top;
use super::testing::film_read_here;
use super::*;

#[tokio::test]
async fn the_whole_film_is_listed_at_once_and_every_segment_of_it_is_there() {
    let (shelf, _dir) = film_read_here();

    let playlist = shelf.text(PLAYLIST).await.expect("a playlist");

    let names: Vec<&str> = playlist.lines().filter(|line| line.starts_with("seg_")).collect();
    assert_eq!(names, ["seg_00000.m4s", "seg_00001.m4s", "seg_00002.m4s"]);
    for name in names {
        let segment = shelf.read(name).await.expect("a segment");
        assert!(top(&segment, b"moof").is_some(), "{name}");
    }
}

#[tokio::test]
async fn a_segment_past_the_last_is_not_there() {
    let (shelf, _dir) = film_read_here();

    assert_eq!(shelf.read(&seg_name(3)).await, None);
}

#[tokio::test]
async fn a_name_no_segment_has_is_not_there() {
    let (shelf, _dir) = film_read_here();

    assert_eq!(shelf.read("ffmpeg.log").await, None);
}

#[tokio::test]
async fn the_prelude_of_a_film_is_its_first_four_seconds_in_half_seconds() {
    let (shelf, _dir) = film_read_here();

    let prelude = shelf.prelude();

    let written = prelude.text(PLAYLIST).await.expect("a playlist");
    assert!(prelude::is_whole(&written), "{written}");
    assert!(prelude.read(&seg_name(7)).await.is_some());
    assert_eq!(prelude.read(&seg_name(8)).await, None);
}

#[tokio::test]
async fn the_prelude_of_a_film_can_be_read_again_once_it_was_let_go() {
    let (shelf, _dir) = film_read_here();
    let prelude = shelf.prelude();
    let before = prelude.read(&seg_name(1)).await;

    prelude.forget();

    assert_eq!(prelude.read(&seg_name(1)).await, before);
}

#[tokio::test]
async fn the_head_of_a_segment_is_as_long_as_it_was_asked_for() {
    let (shelf, _dir) = film_read_here();

    let head = shelf.head(&seg_name(0), 64).await.expect("a segment");

    let whole = shelf.read(&seg_name(0)).await.expect("a segment");
    assert_eq!(head, whole[..64]);
}

#[tokio::test]
async fn a_segment_given_in_parts_is_made_once() {
    let (shelf, _dir) = film_read_here();

    shelf.taken_apart(1, false);
    let first = shelf.read(&seg_name(1)).await.expect("a segment");
    shelf.taken_apart(1, true);
    let last = shelf.read(&seg_name(1)).await;

    assert_eq!(last.as_deref(), Some(&first[..]));
    assert_eq!(shelf.given(), (1, first.len() as u64));
}

#[tokio::test]
async fn a_segment_given_whole_is_not_kept() {
    let (shelf, _dir) = film_read_here();

    shelf.taken_apart(0, false);
    shelf.read(&seg_name(0)).await.expect("a segment");
    shelf.taken_apart(1, true);
    shelf.read(&seg_name(1)).await.expect("a segment");

    let Shelf::Film(film) = &shelf else {
        panic!("a film is read here");
    };
    assert!(film.held(0).is_none());
    assert!(film.held(1).is_none());
}

#[tokio::test]
async fn a_film_says_how_much_of_it_was_made() {
    let (shelf, _dir) = film_read_here();

    shelf.read(&seg_name(0)).await.expect("a segment");

    let progress = shelf.progress();
    assert_eq!(progress.out_time_ms, 2000);
    assert!(progress.speed > 0.0);
}

#[test]
fn a_film_is_made_as_many_times_faster_than_it_plays_as_it_takes_less_time() {
    let two_seconds_in_half_a_one = Made {
        film_ms: AtomicU64::new(2000),
        spent_us: AtomicU64::new(500_000),
        ..Made::default()
    };

    assert_eq!(two_seconds_in_half_a_one.progress().speed, 4.0);
    assert_eq!(Made::default().progress().speed, 0.0);
}

#[tokio::test]
async fn the_pictures_of_a_segment_come_without_its_sound() {
    let (shelf, _dir) = film_read_here();

    let pictures = shelf.pictures(0).await.expect("the pictures");

    let whole = shelf.read(&seg_name(0)).await.expect("a segment");
    assert!(pictures.len() < whole.len());
}

#[tokio::test]
async fn a_film_gone_from_the_disk_gives_nothing_more() {
    let (shelf, dir) = film_read_here();
    let clip = std::fs::OpenOptions::new().write(true).open(dir.path().join("clip.mp4"));
    clip.expect("the clip").set_len(64).expect("cut the clip short");

    assert_eq!(shelf.read(&seg_name(1)).await, None);
    assert!(!shelf.is_whole().await);
}

#[tokio::test]
async fn a_film_read_here_is_whole_and_a_folder_ffmpeg_writes_in_never_is() {
    let (shelf, dir) = film_read_here();

    assert!(shelf.is_whole().await);
    assert!(!Shelf::Folder(dir.path().to_path_buf()).is_whole().await);
}

#[tokio::test]
async fn a_segment_given_in_parts_is_let_go_with_the_rest() {
    let (shelf, _dir) = film_read_here();
    shelf.taken_apart(0, false);
    shelf.read(&seg_name(0)).await.expect("a segment");

    shelf.forget();

    let Shelf::Film(film) = &shelf else {
        panic!("a film is read here");
    };
    assert!(film.held(0).is_none());
}

#[tokio::test]
async fn a_film_cut_at_its_keyframes_has_no_half_seconds_to_give() {
    let (shelf, _dir) = film_read_here();

    let Shelf::Film(film) = &shelf else {
        panic!("a film is read here");
    };

    assert!(film.clone().opening().await.is_none());
}

#[tokio::test]
async fn a_segment_ffmpeg_wrote_may_lean_on_the_one_before_and_one_made_here_never_does() {
    let (shelf, dir) = film_read_here();

    assert!(!shelf.leans_back(1).await);
    assert!(Shelf::Folder(dir.path().to_path_buf()).leans_back(1).await);
}

#[test]
fn nothing_is_made_out_of_a_folder() {
    let folder = Shelf::Folder(PathBuf::new());

    assert_eq!(folder.given(), (0, 0));
}
