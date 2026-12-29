use super::super::testing::frame as fields;
use super::*;

const TELLS_NOTHING: [(u32, u32); 7] = [(0, 1); 7];
const FRAME_OFFSET: (u32, u32) = (0, 2);

fn stereo() -> Frame {
    Frame {
        is_enhanced: true,
        blocks: 6,
        layout: 2,
        size: 768,
        ..Frame::default()
    }
}

fn read(frame: &Frame, parts: &[&[(u32, u32)]]) -> (Plan, usize) {
    let bytes = fields(&parts.concat(), 64);
    let mut bits = Bits::at(&bytes, 0);
    let plan = Plan::read(&mut bits, frame);
    (plan, bits.passed())
}

fn strategies(plan: &Plan, channel: usize) -> [u8; MOST_BLOCKS] {
    plan.strategies.map(|strategies| strategies[channel])
}

#[test]
fn strategies_come_by_block_or_as_one_of_the_usual_runs() {
    let frame = Frame {
        has_bass: true,
        ..stereo()
    };
    let begins = |by_block| [(by_block, 1), (0, 1), FRAME_OFFSET, (0, 1)];
    let shares_from_the_second = [(0, 1), (1, 1), (1, 1), (0, 1), (0, 1), (0, 1), (0, 1)];
    let bass = [(1, 1), (0, 1), (0, 1), (1, 1), (0, 1), (0, 1)];
    let offset = [(20, 6), (3, 4), (0, 1)];
    let by_run = [(9, 5), (0, 5), (31, 5)];
    let by_block: Vec<(u32, u32)> = [&[1, 2][..], &[3, 0, 1].repeat(5)]
        .concat()
        .iter()
        .map(|strategy| (*strategy, 2))
        .collect();

    let (run, read_run) = read(
        &frame,
        &[
            &begins(0),
            &TELLS_NOTHING,
            &shares_from_the_second,
            &by_run,
            &bass,
            &offset,
        ],
    );
    let (each, read_each) = read(
        &frame,
        &[
            &begins(1),
            &TELLS_NOTHING,
            &shares_from_the_second,
            &by_block,
            &bass,
            &offset,
        ],
    );

    assert_eq!(strategies(&run, SHARED), STRATEGIES[9]);
    assert_eq!(
        (strategies(&run, 1), strategies(&run, 2)),
        (STRATEGIES[0], STRATEGIES[31])
    );
    assert_eq!(strategies(&run, BASS), [1, 0, 0, 1, 0, 0]);
    assert_eq!(read_run, 5 + 7 + 7 + 15 + 6 + 11);
    assert_eq!(strategies(&each, SHARED), [0, 3, 3, 3, 3, 3]);
    assert_eq!(
        (strategies(&each, 1), strategies(&each, 2)),
        ([1, 0, 0, 0, 0, 0], [2, 1, 1, 1, 1, 1])
    );
    assert_eq!(read_each, 5 + 7 + 7 + 34 + 6 + 11);
    assert_eq!(
        run.sharing,
        [Some(false), Some(true), None, None, None, None]
    );
    assert_eq!(run.offsets, Offsets::Frame(((20 - 15) * 16 + 3) * 4));
}

#[test]
fn what_blocks_may_say_is_told_one_flag_each() {
    let single = Frame {
        layout: 1,
        ..stereo()
    };
    let told = |flags| {
        read(
            &single,
            &[&[(0, 2), (2, 2), (0, 1), (flags, 6), (0, 1), (0, 5), (0, 1)]],
        )
        .0
    };

    let (some, others) = (told(0b101_010).tells, told(0b010_101).tells);

    assert_eq!((some.shapes, some.noise, some.model), (true, false, true));
    assert_eq!(
        (some.gains, some.changes, some.skipped),
        (false, true, false)
    );
    assert_eq!(
        (others.shapes, others.noise, others.model),
        (false, true, false)
    );
    assert_eq!(
        (others.gains, others.changes, others.skipped),
        (true, false, true)
    );
}

#[test]
fn a_channel_whose_exponents_come_once_may_be_adaptive() {
    let shares = [(1, 1), (0, 1), (0, 1), (0, 1), (0, 1), (0, 1)];
    let shares_anew = [(1, 1), (1, 1), (1, 1), (0, 1), (0, 1), (0, 1), (0, 1)];
    let runs = [(0, 5), (0, 5), (4, 5)];
    let begins = [(0, 1), (1, 1), (1, 2), (0, 1)];

    let (plan, passed) = read(
        &stereo(),
        &[
            &begins,
            &TELLS_NOTHING,
            &shares,
            &runs,
            &[(1, 1), (1, 1), (0, 1)],
        ],
    );
    let (anew, _) = read(
        &stereo(),
        &[
            &begins,
            &TELLS_NOTHING,
            &shares_anew,
            &runs,
            &[(1, 1), (1, 1), (0, 1)],
        ],
    );

    assert_eq!(
        plan.is_adaptive,
        [true, true, false, false, false, false, false]
    );
    assert_eq!(
        anew.is_adaptive,
        [false, true, false, false, false, false, false]
    );
    assert_eq!(plan.offsets, Offsets::Block);
    assert_eq!(passed, 5 + 7 + 6 + 15 + 2 + 1);
}

#[test]
fn a_short_frame_has_its_strategies_by_block() {
    let frame = Frame {
        blocks: 2,
        layout: 1,
        is_convertible: true,
        ..stereo()
    };

    let (plan, passed) = read(
        &frame,
        &[
            &[(2, 2), (0, 1)],
            &TELLS_NOTHING,
            &[(1, 2), (0, 2), (1, 1), (0, 5), (0, 1)],
        ],
    );

    assert_eq!(strategies(&plan, 1), [1, 0, 0, 0, 0, 0]);
    assert_eq!(plan.offsets, Offsets::Channel);
    assert_eq!(passed, 3 + 7 + 4 + 6 + 1);
}

#[test]
fn edges_are_softened_by_so_much_for_each_channel() {
    let softens = [(0, 6), (1, 1)];
    let blurs = [(1, 1)];
    let blurred = [(1, 1), (0, 18), (0, 1)];
    let shares_nothing = [(0, 1); 6];

    let (plan, passed) = read(
        &stereo(),
        &[
            &[(0, 2), (1, 2)],
            &blurs,
            &softens,
            &shares_nothing,
            &[(0, 10)],
            &blurred,
            &[(1, 1), (9, 5), (0, 1), (0, 1)],
        ],
    );

    assert_eq!(plan.softened[..3], [None, Some(9), None]);
    assert_eq!(passed, 4 + 1 + 7 + 6 + 10 + 20 + 7 + 1);
}

#[test]
fn where_each_block_begins_is_passed_over() {
    let frame = Frame {
        layout: 1,
        ..stereo()
    };
    let begins = [(0, 2), (1, 2), (0, 1)];

    let passed = |size| {
        read(
            &Frame { size, ..frame },
            &[&begins, &TELLS_NOTHING, &[(0, 5), (1, 1)]],
        )
        .1
    };

    assert_eq!(passed(768), 18 + 5 * (4 + 9));
    assert_eq!(passed(1024), 18 + 5 * (4 + 9));
    assert_eq!(passed(1026), 18 + 5 * (4 + 10));
}
