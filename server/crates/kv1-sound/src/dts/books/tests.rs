use super::*;

fn all() -> impl Iterator<Item = Codes> {
    let [depths, changes, scales] = [&codes::DEPTHS[..], &codes::CHANGES, &codes::SCALES];
    let books = [depths, changes, scales, &codes::SAMPLES, &codes::FINER];
    books.into_iter().flatten().copied()
}

#[test]
fn every_run_of_bits_begins_with_one_code_of_a_book() {
    for (values, lengths) in all() {
        let covered: u32 = lengths.iter().map(|bits| 1 << (16 - bits)).sum();

        assert_eq!(values.len(), lengths.len());
        assert_eq!(covered, 1 << 16, "{values:?}");
    }
}

#[test]
fn a_code_is_read_as_what_it_stands_for() {
    for codes in all() {
        let book = Book::of(codes);
        let mut code = 0u32;
        for (value, length) in codes.0.iter().zip(codes.1) {
            let bytes = (code << 16 | 0xFFFF).to_be_bytes();
            let last = code + (1 << (16 - length));
            let until = ((last - 1) << 16).to_be_bytes();
            for bytes in [bytes, until] {
                let mut bits = Bits::at(&bytes, 0);

                assert_eq!(book.read(&mut bits), i32::from(*value));
                assert_eq!(bits.passed(), usize::from(*length));
            }
            code = last;
        }
    }
}

#[test]
fn samples_go_as_far_under_zero_as_over_it() {
    const STEPS: [i8; 10] = [3, 5, 7, 9, 13, 17, 25, 33, 65, 127];
    const BOOKS: [usize; 10] = [1, 3, 3, 3, 3, 7, 7, 7, 7, 7];

    for (at, (steps, count)) in STEPS.into_iter().zip(BOOKS).enumerate() {
        for choice in 0..count {
            let first: usize = BOOKS[..at].iter().sum();
            let mut samples = codes::SAMPLES.into_iter().chain(codes::FINER);
            let mut values = samples.nth(first + choice).expect("a book").0.to_vec();
            values.sort_unstable();
            let furthest = if steps == 127 { 64 } else { steps / 2 };

            assert!(values.into_iter().eq(-furthest..=furthest), "{at} {choice}");
            assert!(books().samples(at + 1, choice).is_some());
        }
        assert!(books().samples(at + 1, count).is_none());
    }
    assert!(books().samples(0, 0).is_none());
    assert!(books().samples(11, 0).is_none());
}
