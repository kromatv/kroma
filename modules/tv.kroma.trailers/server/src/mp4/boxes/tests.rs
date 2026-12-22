use super::*;

use crate::mp4::body::boxed;

fn refusal(buf: &[u8]) -> Option<String> {
    children(buf).err().map(|error| error.to_string())
}

#[test]
fn children_walks_siblings_and_keeps_each_box_whole() {
    let buf = [boxed(b"free", &[&[1, 2]]), boxed(b"skip", &[])].concat();

    let found = children(&buf).unwrap();

    assert_eq!(found.len(), 2);
    assert_eq!(&found[0].kind, b"free");
    assert_eq!(found[0].body, &[1, 2]);
    assert_eq!(found[1].whole, boxed(b"skip", &[]).as_slice());
}

#[test]
fn a_box_claiming_more_than_its_parent_holds_is_refused() {
    let whole = [boxed(b"skip", &[]), boxed(b"free", &[&[0; 4]])].concat();
    let claiming = |size: u8| {
        let mut buf = whole.clone();
        buf[11] = size;
        refusal(&buf)
    };

    let refusals = [claiming(12), claiming(13), claiming(200)];

    let overruns = Some("a free box overruns its parent".to_string());
    assert_eq!(refusals, [None, overruns.clone(), overruns]);
}

#[test]
fn a_box_smaller_than_its_own_header_is_refused() {
    let small = [&[0, 0, 0, 7][..], b"free"].concat();
    let large = [&[0, 0, 0, 1][..], b"free", &15u64.to_be_bytes()].concat();

    let refusals = [refusal(&small), refusal(&large)];

    let overruns = Some("a free box overruns its parent".to_string());
    assert_eq!(refusals, [overruns.clone(), overruns]);
}

#[test]
fn a_size_that_wraps_back_to_the_start_of_the_parent_is_refused() {
    let wrapping = [&[0, 0, 0, 1][..], b"free", &(u64::MAX - 7).to_be_bytes()].concat();
    let buf = [boxed(b"skip", &[]), wrapping].concat();

    let refused = refusal(&buf);

    assert_eq!(refused.as_deref(), Some("a free box overruns its parent"));
}

#[test]
fn a_box_with_a_size_of_zero_runs_to_the_end_of_its_parent() {
    let buf = [&boxed(b"skip", &[])[..], &[0, 0, 0, 0], b"free", &[1, 2, 3]].concat();

    let found = children(&buf).unwrap();

    assert_eq!(found[1].body, &[1, 2, 3]);
}

#[test]
fn a_box_with_a_long_size_starts_its_body_after_it() {
    let large = [&[0, 0, 0, 1][..], b"free", &18u64.to_be_bytes(), &[1, 2]].concat();
    let buf = [&large[..], &boxed(b"skip", &[])].concat();

    let found = children(&buf).unwrap();

    assert_eq!(found[0].body, &[1, 2]);
    assert_eq!(&found[1].kind, b"skip");
}

#[test]
fn a_long_size_cut_before_its_last_byte_is_refused() {
    let buf = [&[0, 0, 0, 1][..], b"free", &[0; 7]].concat();

    let refused = refusal(&buf);

    assert_eq!(refused.as_deref(), Some("a box ends before its fields do"));
}

#[test]
fn a_missing_box_is_named_with_its_unprintable_bytes_hidden() {
    let refused = need(&boxed(b"skip", &[]), b"a\0 z").err();

    assert_eq!(refused.unwrap().to_string(), "no a??z box");
}

#[test]
fn every_box_of_a_kind_is_found_in_order() {
    let buf = [
        boxed(b"trun", &[&[1]]),
        boxed(b"tfdt", &[]),
        boxed(b"trun", &[&[2]]),
    ]
    .concat();

    let found = every(&buf, b"trun").unwrap();

    let bodies: Vec<&[u8]> = found.iter().map(|child| child.body).collect();
    assert_eq!(bodies, [&[1], &[2]]);
}
