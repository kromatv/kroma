use super::super::testing::frame;
use super::*;

fn read(model: &mut Model, fields: &[(u32, u32)], how: (bool, bool)) -> usize {
    let bytes = frame(fields, 8);
    let mut bits = Bits::at(&bytes, 0);
    model.read(&mut bits, how, &mut []);
    bits.passed()
}

fn values(model: &Model) -> [i32; 5] {
    [
        model.slow_decay,
        model.fast_decay,
        model.slow_gain,
        model.knee,
        model.floor,
    ]
}

const TOLD: [(u32, u32); 6] = [(1, 1), (3, 2), (0, 2), (1, 2), (3, 2), (5, 3)];

#[test]
fn every_part_is_a_place_among_the_ones_there_are() {
    let mut model = Model::default();

    assert_eq!(read(&mut model, &TOLD, (true, true)), 12);

    assert_eq!(values(&model), [21, 63, 0x4D8, 0xB00, 0x170]);
}

#[test]
fn a_model_that_is_not_told_again_stays() {
    let mut model = Model::default();
    read(&mut model, &TOLD, (true, true));

    assert_eq!(read(&mut model, &[(0, 1)], (true, false)), 1);
    assert_eq!(read(&mut model, &[], (false, false)), 0);

    assert_eq!(values(&model), [21, 63, 0x4D8, 0xB00, 0x170]);
}

#[test]
fn a_frame_that_never_tells_it_has_the_usual_one() {
    let mut model = Model {
        halved: 1,
        ..Model::default()
    };

    assert_eq!(read(&mut model, &[], (false, true)), 0);

    assert_eq!(values(&model), [9, 41, 0x4D8, 0x900, -2048]);
}

#[test]
fn at_half_the_rate_sounds_fade_half_as_fast() {
    let mut model = Model {
        halved: 1,
        ..Model::default()
    };

    read(&mut model, &TOLD, (true, true));

    assert_eq!(values(&model)[..2], [10, 31]);
}
