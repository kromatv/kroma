use super::super::write;
use super::*;
use crate::bits::testing::written;
use crate::writer::Writer;

type Fields = Vec<(u32, u32)>;

fn code((width, code): (u8, u32)) -> (u32, u32) {
    (code, width.into())
}

// Every run of lines `book` has a code for, each other one of them below zero where the
// signs follow the code.
fn runs(book: &Book) -> impl Iterator<Item = Vec<i32>> {
    let base = book.base as i32;
    (0..base.pow(book.lines as u32)).map(move |place| {
        let digits = (0..book.lines as u32).map(|at| place / base.pow(at) % base);
        let each = digits.enumerate().map(|(at, digit)| match book.zero {
            Some(zero) => digit - zero,
            None => digit * [1, -1][at % 2],
        });
        each.collect()
    })
}

// How a frame tells `run`: its code, the signs that follow, and lines past the book.
fn told(book: &Book, run: &[i32]) -> Fields {
    let signs = run.iter().filter(|line| **line != 0 && book.zero.is_none());
    let past = run.iter().filter(|line| line.unsigned_abs() == MOST);
    let told = std::iter::once(code(book.code(run)));
    told.chain(signs.map(|line| (u32::from(*line < 0), 1)))
        .chain(past.flat_map(|_| [(0, 1), (0, 4)]))
        .collect()
}

#[test]
fn every_code_of_every_book_is_read_as_the_lines_it_was_written_for() {
    for (number, book) in (1..).zip(&BOOKS) {
        for run in runs(book) {
            let told = told(book, &run);
            let mut bits = written(&[&told[..], &[(1, 1)]].concat());
            bits.push(0);
            let mut bits = Bits::at(&bits, 0);
            let mut lines = vec![0; run.len()];

            read(&mut bits, &mut lines, number);

            assert_eq!(lines, run, "book {number}");
            assert!(bits.flag(), "book {number}, what follows {run:?}");
        }
    }
}

#[test]
fn every_change_of_step_is_read() {
    for (change, told) in (-60..).zip(STEPS) {
        let bits = written(&[code(told)]);

        assert_eq!(read_change(&mut Bits::at(&bits, 0)), change);
    }
}

#[test]
fn a_line_past_the_book_takes_as_many_bits_as_it_needs() {
    let open = code(BOOKS[OPEN - 1].codes[16 * 17]);
    let lines_of = |more: &[(u32, u32)]| {
        let mut lines = [0; 2];
        let bits = written(&[&[open, (0, 1)], more].concat());
        read(&mut Bits::at(&bits, 0), &mut lines, OPEN);
        lines
    };

    assert_eq!(lines_of(&[(0, 1), (15, 4)]), [31, 0]);
    assert_eq!(lines_of(&[(0b1110, 4), (5, 7)]), [133, 0]);
    assert_eq!(lines_of(&[(0x1FE, 9), (0xFFF, 12)]), [8191, 0]);
}

#[test]
fn the_loudest_lines_are_read_as_they_were_written_and_so_is_what_follows() {
    for line in [16, 31, 32, 2047, 2048, 4095, 4096, 4595, 8191] {
        let mut out = Writer::default();
        write(&mut out, &[line, -line], OPEN);
        out.put(1, 1);
        out.close();
        let mut bits = Bits::at(out.bytes(), 0);
        let mut lines = [0; 2];

        read(&mut bits, &mut lines, OPEN);

        assert_eq!(lines, [line, -line]);
        assert!(bits.flag(), "what follows {line}");
    }
}
