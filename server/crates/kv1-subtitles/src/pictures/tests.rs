use super::Pictures;

#[test]
fn a_track_of_pictures_is_read_as_what_it_is() {
    let of = |codec: &str| Pictures::of(codec, b"size: 720x480");
    const NOT_A_START: &[u8] = &[0x16, 0, 0];

    let blu_ray = of("S_HDMV/PGS").expect("a reader");
    let dvd = of("S_VOBSUB").expect("a reader");

    assert!(!blu_ray.stands_alone(NOT_A_START));
    assert!(dvd.stands_alone(NOT_A_START));
    assert!(of("S_TEXT/UTF8").is_none());
}

#[test]
fn bytes_that_are_no_subtitle_change_nothing() {
    for codec in ["S_HDMV/PGS", "S_VOBSUB"] {
        let mut reader = Pictures::of(codec, b"").expect("a reader");

        assert!(reader.read(&[]).is_none(), "{codec}");
        assert!(reader.read(&[0xFF; 64]).is_none(), "{codec}");
    }
}
