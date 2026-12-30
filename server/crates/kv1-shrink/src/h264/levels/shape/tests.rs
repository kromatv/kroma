use super::shape;

#[test]
fn each_sort_of_blocks_has_states_of_its_own() {
    let shapes = [0, 1, 2, 3, 4].map(|nth| shape(nth, 0, 15));

    let states = shapes.map(|shape| [shape.holds, shape.is_level, shape.is_last, shape.sizes]);

    assert_eq!(
        states,
        [
            [85, 105, 166, 227],
            [89, 120, 181, 237],
            [93, 134, 195, 247],
            [97, 149, 210, 257],
            [101, 152, 213, 266],
        ]
    );
    assert_eq!(shapes.map(|shape| shape.most_deep), [4, 4, 4, 3, 4]);
}
