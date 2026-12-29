use super::*;

#[test]
fn there_are_as_many_ways_as_the_definition_says() {
    let ways = ways();

    for pulses in 1..100 {
        let two = 2 * pulses - 1;
        let three = 2 * pulses * pulses - 2 * pulses + 1;
        assert_eq!(ways[1][pulses], 1);
        assert_eq!(ways[2][pulses], two as u32);
        assert_eq!(ways[3][pulses], three as u32);
    }
}

#[test]
fn lines_and_pulses_may_be_exchanged() {
    assert_eq!(way(3, 9), way(9, 3));
    assert_eq!(way(3, 9), 145);
}
