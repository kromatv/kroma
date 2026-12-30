use super::Mover;
use crate::moved::Rect;
use crate::plane::Plane;

#[test]
fn a_part_drawn_from_no_picture_stays_as_it_is() {
    let mut plane = Plane::new([16; 2]);
    plane.each.fill(7);
    let part = Rect {
        at: [0; 2],
        size: [16; 2],
    };

    Mover::default().draw((std::slice::from_mut(&mut plane), part), [None, None]);

    assert!(plane.each.iter().all(|sample| *sample == 7));
}
