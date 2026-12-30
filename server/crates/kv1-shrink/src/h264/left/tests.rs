use super::of_chroma;

#[test]
fn the_chroma_is_finer_than_the_luma_from_thirty_on() {
    let told = [-3, 0, 29, 30, 33, 34, 39, 43, 51, 60];

    let coarse = told.map(of_chroma);

    assert_eq!(coarse, [0, 0, 29, 29, 32, 32, 35, 37, 39, 39]);
}
