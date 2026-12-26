use super::*;

fn mp4_box(kind: &[u8; 4], body: &[u8]) -> Vec<u8> {
    let size = u32::try_from(body.len() + 8).unwrap();
    [&size.to_be_bytes()[..], kind, body].concat()
}

fn sized(size: u32, kind: &[u8; 4], body: &[u8]) -> Vec<u8> {
    [&size.to_be_bytes()[..], kind, body].concat()
}

fn kinds(buf: &[u8]) -> Vec<[u8; 4]> {
    children(buf, 0..buf.len())
        .map(|child| child.kind)
        .collect()
}

#[test]
fn every_box_is_walked_in_the_order_it_is_written() {
    let buf = [mp4_box(b"moof", b"abc"), mp4_box(b"mdat", b"")].concat();

    let walked: Vec<_> = children(&buf, 0..buf.len())
        .map(|child| (child.kind, child.start, child.inner()))
        .collect();

    assert_eq!(walked, [(*b"moof", 0, 8..11), (*b"mdat", 11, 19..19)]);
}

#[test]
fn a_box_is_found_inside_the_one_that_holds_it_and_nowhere_else() {
    let traf = mp4_box(b"traf", &mp4_box(b"tfdt", &[1, 0, 0, 0]));
    let buf = [mp4_box(b"moof", &traf), mp4_box(b"tfdt", &[0])].concat();

    let moof = top(&buf, b"moof").unwrap();
    let traf = first(&buf, &moof, b"traf").unwrap();
    let tfdt = first(&buf, &traf, b"tfdt").unwrap();

    assert_eq!(tfdt.version(&buf), 1);
    assert!(first(&buf, &moof, b"tfdt").is_none());
    assert!(top(&buf, b"traf").is_none());
}

#[test]
fn a_box_with_nothing_in_it_is_of_version_zero() {
    let buf = mp4_box(b"tfdt", b"");

    assert_eq!(top(&buf, b"tfdt").unwrap().version(&buf), 0);
}

#[test]
fn a_box_of_size_zero_runs_to_the_end_of_what_holds_it() {
    let buf = sized(0, b"mdat", b"abcdef");

    let mdat = top(&buf, b"mdat").unwrap();

    assert_eq!(mdat.inner(), 8..14);
}

#[test]
fn a_box_of_size_one_carries_its_size_after_its_name() {
    let large = [&19_u64.to_be_bytes()[..], b"abc"].concat();
    let buf = [sized(1, b"mdat", &large), mp4_box(b"free", b"")].concat();

    let mdat = top(&buf, b"mdat").unwrap();

    assert_eq!(mdat.inner(), 16..19);
    assert_eq!(kinds(&buf), [*b"mdat", *b"free"]);
}

#[test]
fn a_walk_stops_at_a_box_that_does_not_fit() {
    let whole = mp4_box(b"moof", b"");
    let broken = [
        sized(9, b"mdat", b""),
        sized(7, b"mdat", b""),
        sized(u32::MAX, b"mdat", b"abc"),
        sized(1, b"mdat", b"abc"),
        sized(1, b"mdat", &15_u64.to_be_bytes()),
        sized(1, b"mdat", &u64::MAX.to_be_bytes()),
        b"\0\0\0\x08mda".to_vec(),
    ];

    for tail in broken {
        assert_eq!(kinds(&[whole.clone(), tail].concat()), [*b"moof"]);
    }
    assert!(kinds(b"").is_empty());
}

#[test]
fn a_time_is_read_and_written_as_wide_as_its_version_says() {
    let mut buf = [0xff_u8; 12];

    write_time(&mut buf, 0, 1, 7);
    write_time(&mut buf, 8, 0, 9);

    assert_eq!(read_time(&buf, 0, 1), Some(7));
    assert_eq!(read_time(&buf, 8, 0), Some(9));
    assert_eq!(buf, [0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 9]);
}

#[test]
fn a_time_too_large_for_a_narrow_field_is_written_as_its_largest() {
    let mut buf = [0_u8; 4];

    write_time(&mut buf, 0, 0, u64::MAX);

    assert_eq!(read_u32(&buf, 0), Some(u32::MAX));
}

#[test]
fn a_field_that_runs_past_the_end_is_neither_read_nor_written() {
    let mut buf = [1_u8, 2, 3, 4, 5];

    write_time(&mut buf, 2, 0, 0);
    write_time(&mut buf, usize::MAX, 0, 0);
    write_time(&mut buf, 0, 1, 0);
    raise(&mut buf, (0, 1), 1_u64);

    assert_eq!(buf, [1, 2, 3, 4, 5]);
    assert_eq!(read_u32(&buf, 2), None);
    assert_eq!(read_u64(&buf, 0), None);
    assert_eq!(read_u32(&buf, usize::MAX), None);
}

#[test]
fn a_time_is_never_moved_below_zero_or_past_the_largest() {
    let mut buf = [0_u8; 8];
    write_time(&mut buf, 0, 1, 10);

    reduce(&mut buf, (0, 1), 4_u32);
    let moved_back = read_u64(&buf, 0);
    reduce(&mut buf, (0, 1), 100_u32);
    let floored = read_u64(&buf, 0);
    raise(&mut buf, (0, 1), u64::MAX);
    raise(&mut buf, (0, 1), 1);

    assert_eq!(moved_back, Some(6));
    assert_eq!(floored, Some(0));
    assert_eq!(read_u64(&buf, 0), Some(u64::MAX));
}
