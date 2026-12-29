use super::super::testing::{NO_CHANGE, begun, stereo};
use super::*;
use crate::bits::testing::written;

#[test]
fn a_layer_is_read_from_a_restart_on() {
    let bytes = written(&[begun(&stereo()), vec![(0, 1), (1, 1), (40, 9), (0, 6)]].concat());

    let layer = Layer::begin(&bytes).expect("a layer");

    assert_eq!((layer.restart, layer.params.lasting), (stereo(), 40));
}

#[test]
fn a_layer_goes_on_as_it_was() {
    let mut layer = Layer::begin(&written(&[begun(&stereo()), vec![(0, 7)]].concat()));

    let same = |layer: &mut Option<Layer>, fields: &[(u32, u32)]| {
        let bytes = written(fields);
        Layer::go_on(layer, &mut Bits::at(&bytes, 0)).map(|layer| layer.params.lasting)
    };

    assert_eq!(same(&mut layer, &[NO_CHANGE]), Some(8));
    assert_eq!(same(&mut layer, &[(0b1001, 4), (16, 9), (0, 6)]), Some(16));
    assert_eq!(same(&mut None, &[NO_CHANGE]), None);
}

#[test]
fn noise_is_always_the_same_from_a_restart_on() {
    let restart = Restart {
        noise: 1,
        seed: 0x12_3456,
        ..stereo()
    };
    let layer = Layer::begin(&written(&[begun(&restart), vec![(0, 7)]].concat()));
    let mut layer = layer.expect("a layer");
    let mut channels = [vec![0; 2], vec![0; 2], vec![7; 2]];

    layer.add_noise(&mut channels[..1]);
    layer.add_noise(&mut channels);

    assert_eq!(channels, [vec![72, -182], vec![208, 164], vec![7; 2]]);
}
