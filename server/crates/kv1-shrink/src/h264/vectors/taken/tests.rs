use super::Share;

#[test]
fn a_picture_weighs_more_the_nearer_it_is() {
    let weights = |order, between| Share::between(order, between).weights();

    assert_eq!(weights(2, [0, 8]), [48, 16]);
    assert_eq!(weights(6, [0, 8]), [16, 48]);
}

#[test]
fn two_pictures_shown_at_once_weigh_the_same_and_vectors_through_them_stay() {
    let share = Share::between(2, [8, 8]);

    assert_eq!(share.weights(), [32, 32]);
    assert_eq!(share.of([5, -3]), [5, -3]);
}
