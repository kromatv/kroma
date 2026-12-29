use super::super::here::Standing;
use super::super::tests::sent::{DOLBY, film, keeping};
use super::super::{Sound, shelf};
use super::*;

#[test]
fn a_long_transfer_writes_down_what_it_learned_as_it_goes() {
    let dir = kroma_testing::temp_dir("transfer-noted");
    let wanted = keeping(&film(dir.path(), "film.mp4", &DOLBY), Sound::Copied);
    let root = dir.path().join("offline");
    let store = Arc::new(Store::open(root.clone()));
    let key = shelf::key(&wanted).expect("a key");
    let Standing::Ready(whole, _) = store.here.standing(&key, &wanted) else {
        panic!("not ready");
    };
    let noted = Instant::now().checked_sub(NOTED_EVERY * 2).expect("two minutes ago");
    let (out, _line) = mpsc::channel(4);
    let line = Line {
        _read: page_cache::release_while_reading(&wanted.input),
        transfer: Transfer { store, key, film: wanted.input, whole },
        out,
        turn: Mutex::new(Turn { parts: None, from: Some(0), noted }),
    };
    let notes = || std::fs::read_dir(&root).expect("the folder").count();
    let before = notes();

    let part = line.next();

    assert!(part.is_some());
    assert_eq!((before, notes()), (0, 1));
    assert!(lock(&line.turn).noted > noted);
}
