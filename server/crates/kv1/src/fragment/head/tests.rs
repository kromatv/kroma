use super::*;

fn shot(decoded: i64, shown: i64, len: u32) -> Shot {
    Shot {
        decoded,
        shown,
        is_key: decoded == 0,
        len,
    }
}

fn pictures() -> Pictures {
    Pictures {
        coded: Coded::default(),
        each: vec![shot(0, 80, 5), shot(40, 160, 7)],
        until: 80,
    }
}

fn led(sequence: u32, sounds: &[Sounds], texts: &[Lines]) -> Vec<u8> {
    head(
        sequence,
        &Runs {
            pictures: &pictures(),
            sounds,
            texts,
        },
    )
}

fn numbers(bytes: &[u8]) -> Vec<u32> {
    let (each, _) = bytes.as_chunks();
    each.iter().map(|each| u32::from_be_bytes(*each)).collect()
}

fn content<'a>(head: &'a [u8], name: &[u8; 4], nth: usize) -> &'a [u8] {
    let named = head.windows(4).enumerate().filter(|(_, four)| four == name);
    let (at, _) = named.clone().nth(nth).expect("the box");
    let len = numbers(&head[at - 4..at])[0] as usize;
    &head[at + 4..at - 4 + len]
}

#[test]
fn each_picture_says_how_long_it_lasts_how_large_it_is_and_when_it_is_shown() {
    let head = led(1, &[], &[]);

    let told = numbers(content(&head, b"trun", 0));

    let len = head.len() as u32;
    let first = [40, 5, STANDS_ALONE, 80];
    let second = [40, 7, LEANS_ON_OTHERS, 120];
    assert_eq!(told[1..3], [2, len]);
    assert_eq!(told[3..], [first, second].concat());
}

#[test]
fn the_sound_is_found_after_the_pictures() {
    let sounds = Sounds {
        from: 1536,
        step: 1024,
        sizes: vec![3, 4],
    };

    let head = led(1, &[sounds], &[]);

    let told = numbers(content(&head, b"trun", 1));
    assert_eq!(told[1..], [2, head.len() as u32 + 12, 3, 4]);
    assert_eq!(numbers(content(&head, b"tfdt", 1))[1..], [0, 1536]);
    assert_eq!(
        numbers(content(&head, b"tfhd", 1))[1..],
        [SOUND, 1024, STANDS_ALONE]
    );
}

#[test]
fn a_piece_without_sound_says_nothing_of_it() {
    let head = led(1, &[Sounds::default()], &[Lines::default()]);

    assert_eq!(head.windows(4).filter(|four| four == b"traf").count(), 1);
}

#[test]
fn the_data_is_as_long_as_everything_in_it() {
    let sounds = Sounds {
        from: 0,
        step: 1024,
        sizes: vec![3, 4],
    };

    let head = led(9, &[sounds], &[]);

    let (len, name) = head[head.len() - 8..].split_at(4);
    assert_eq!((numbers(len), name), (vec![8 + 12 + 7], &b"mdat"[..]));
    assert_eq!(numbers(content(&head, b"mfhd", 0)), [0, 9]);
}

#[test]
fn each_sound_and_each_text_is_found_after_the_ones_before_it() {
    let sounds = [3, 4].map(|size| Sounds {
        from: 0,
        step: 1024,
        sizes: vec![size],
    });
    let texts = [Lines {
        from: 90,
        each: vec![(500, 2), (1500, 9)],
    }];

    let head = led(1, &sounds, &texts);

    let places = [0, 1, 2, 3].map(|nth| numbers(content(&head, b"trun", nth))[2]);
    let len = head.len() as u32;
    assert_eq!(places, [len, len + 12, len + 15, len + 19]);
    assert_eq!(numbers(content(&head, b"trun", 3))[3..], [500, 2, 1500, 9]);
    assert_eq!(numbers(content(&head, b"tfdt", 3))[1..], [0, 90]);
    assert_eq!(numbers(content(&head, b"tfhd", 3))[1], 4);
}

#[test]
fn how_long_a_head_is_can_be_told_before_it_is_written() {
    let sounds = [
        Sounds {
            from: 0,
            step: 1024,
            sizes: vec![3, 4, 5],
        },
        Sounds::default(),
    ];
    let texts = [
        Lines::default(),
        Lines {
            from: 90,
            each: vec![(500, 2), (1500, 9)],
        },
    ];

    let head = led(1, &sounds, &texts);

    assert_eq!(head_len(2, &[3, 0], &[0, 2]), head.len());
}
