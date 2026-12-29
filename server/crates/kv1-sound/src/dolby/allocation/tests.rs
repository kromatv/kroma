use super::super::testing::frame;
use super::*;

const SPAN: Range<usize> = 0..253;
const PLAINLY: (bool, bool) = (false, false);

fn model() -> Model {
    let mut model = Model::default();
    model.read(&mut Bits::at(&[], 0), (false, true), &mut []);
    model
}

// A channel with one loud line among quiet ones, and its depths.
fn allocation() -> (Allocation, [u8; LINES]) {
    let mut exponents = [16; LINES];
    exponents[100] = 2;
    let mut allocation = Allocation::default();
    allocation.redo(Redo::All);
    allocation.set_usual_gain();
    (allocation, exponents)
}

fn depths(change: impl FnOnce(&mut Allocation), how: (bool, bool)) -> [u8; LINES] {
    let (mut allocation, exponents) = allocation();
    change(&mut allocation);
    allocation.work_out((&SPAN, &exponents), &model(), how);
    allocation.depths
}

fn read(fields: &[(u32, u32)], how: impl FnOnce(&mut Allocation, &mut Bits<'_>)) -> [u8; LINES] {
    let bytes = frame(fields, 32);
    depths(
        |allocation| how(allocation, &mut Bits::at(&bytes, 0)),
        PLAINLY,
    )
}

#[test]
fn a_loud_line_is_coded_finely_and_hides_the_ones_above_it() {
    let depths = depths(|_| {}, PLAINLY);

    assert!(depths[100] > depths[50], "{depths:?}");
    assert!(depths[50] > depths[115], "{depths:?}");
}

#[test]
fn a_larger_offset_codes_every_line_more_finely() {
    let usual = depths(|_| {}, PLAINLY);
    let finer = depths(|allocation| allocation.set_offset(200), PLAINLY);

    assert!(
        usual[..253]
            .iter()
            .zip(&finer)
            .all(|(usual, finer)| usual <= finer)
    );
    assert!(finer[100] > usual[100]);
}

#[test]
fn the_least_offset_codes_nothing_at_all() {
    let nothing = depths(|allocation| allocation.set_offset(NOTHING_CODED), PLAINLY);

    assert_eq!(nothing, [0; LINES]);
}

#[test]
fn lines_coded_over_six_blocks_have_depths_of_their_own() {
    let level = |table: &[u8; 64], depth: u8| table.iter().position(|one| *one == depth);
    let (plain, adaptive) = (depths(|_| {}, PLAINLY), depths(|_| {}, (false, true)));

    let above = level(&PLAIN, plain[100]).expect("a depth");
    assert!(ADAPTIVE[above..above + 9].contains(&adaptive[100]));
    assert_ne!(plain, adaptive);
}

#[test]
fn changes_are_counted_from_the_end_of_the_one_before() {
    let usual = depths(|_| {}, PLAINLY);
    // Bands 30 and 31 coded more finely by two steps, then band 33 less by one.
    let told = [(1, 3), (30, 5), (2, 4), (2, 3), (1, 5), (1, 4), (4, 3)];

    let changed = read(&told, |allocation, bits| allocation.read_changes(bits));

    let differs = |line: usize| usize::from(BAND_OF[line]);
    for line in 0..253 {
        match differs(line) {
            30 | 31 => assert!(changed[line] > usual[line], "{line}"),
            33 => assert!(changed[line] < usual[line], "{line}"),
            _ => assert_eq!(changed[line], usual[line], "{line}"),
        }
    }
}

#[test]
fn a_change_is_forgotten_when_there_is_none() {
    let usual = depths(|_| {}, PLAINLY);

    let changed = read(&[(0, 3), (30, 5), (2, 4), (2, 3)], |allocation, bits| {
        allocation.read_changes(bits);
        allocation.change_nothing();
    });

    assert_eq!(changed, usual);
}

#[test]
fn with_more_gain_a_loud_line_hides_less() {
    let least = read(&[(0, 3)], |allocation, bits| {
        allocation.read_fast_gain(bits)
    });
    let most = read(&[(7, 3)], |allocation, bits| {
        allocation.read_fast_gain(bits)
    });

    assert!(least[110] <= most[110] && least[100] < most[100]);
}

#[test]
fn nothing_is_worked_out_again_until_something_changes() {
    let (mut allocation, exponents) = allocation();
    allocation.work_out((&SPAN, &exponents), &model(), PLAINLY);
    let bytes = frame(&[(4, 3)], 8);
    allocation.set_offset(0);
    allocation.read_leak(&mut Bits::at(&[0], 0));

    assert_eq!(allocation.redo, Redo::Nothing);
    allocation.set_offset(4);
    assert_eq!(allocation.redo, Redo::Depths);
    allocation.read_fast_gain(&mut Bits::at(&bytes, 0));
    assert_eq!(allocation.redo, Redo::Nothing.max(Redo::Depths));
    allocation.read_fast_gain(&mut Bits::at(&[0], 0));
    assert_eq!(allocation.redo, Redo::Hiding);
    allocation.redo(Redo::Depths);
    assert_eq!(allocation.redo, Redo::Hiding);
}

#[test]
fn the_shared_channel_begins_with_what_is_told_of_the_ones_below() {
    let depths = |leak: u32| {
        let bytes = frame(&[(leak, 3), (0, 3)], 8);
        let (mut allocation, _) = allocation();
        allocation.read_leak(&mut Bits::at(&bytes, 0));
        allocation.work_out((&(133..253), &[14; LINES]), &model(), PLAINLY);
        allocation.depths
    };

    assert!(depths(0)[133] > depths(7)[133]);
    assert_eq!(depths(0)[..133], [0; 133]);
}

#[test]
fn the_bass_knows_nothing_above_its_last_band() {
    let mut exponents = [10; LINES];
    exponents[7..].fill(0);
    let depths = |exponents: &[u8; LINES]| {
        let (mut allocation, _) = allocation();
        allocation.work_out((&(0..7), exponents), &model(), (true, false));
        allocation.depths
    };

    assert_eq!(depths(&exponents), depths(&[10; LINES]));
    assert!(depths(&exponents)[..7].iter().all(|depth| *depth > 0));
}

#[test]
fn another_offset_changes_how_finely_lines_are_coded_and_nothing_else() {
    let finer = depths(|allocation| allocation.set_offset(200), PLAINLY);
    let again = depths(
        |allocation| {
            allocation.work_out((&SPAN, &self::allocation().1), &model(), PLAINLY);
            allocation.set_offset(200);
        },
        PLAINLY,
    );

    assert_eq!(again, finer);
}
