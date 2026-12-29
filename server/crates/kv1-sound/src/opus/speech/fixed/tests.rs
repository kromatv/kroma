use super::*;

#[test]
fn a_quotient_is_near_the_true_one() {
    for (whole, by) in [
        (65_536, 65_536),
        (100_000, 7),
        (-5_000, 3_000),
        (1 << 20, 1 << 28),
        (3, 1 << 30),
    ] {
        let exact = f64::from(whole) / f64::from(by) * 65_536.0;

        let found = f64::from(quotient(whole, by, 16));

        assert!(
            (found - exact).abs() <= 1.0 + exact.abs() / 10_000.0,
            "{found} for {exact}"
        );
    }
}

#[test]
fn an_inverse_is_near_the_true_one() {
    for by in [1 << 16, 90_000, 1 << 24, i32::MAX] {
        let exact = 2f64.powi(47) / f64::from(by);

        let found = f64::from(inverse(by, 47));

        assert!(
            (found - exact).abs() <= 1.0 + exact / 10_000.0,
            "{found} for {exact}"
        );
    }
}

#[test]
fn what_has_no_room_is_as_great_as_can_be() {
    assert_eq!(
        [moved(3, -2), moved(1 << 30, -3), moved(-9, -31)],
        [12, i32::MAX, i32::MIN]
    );
    assert_eq!([moved(1000, 3), moved(1000, 40)], [125, 0]);
}

#[test]
fn a_power_and_a_root_are_near_the_true_ones() {
    for log in [0, 128, 200, 1000, 2047, 2048, 3000, 3967] {
        let exact = (f64::from(log) / 128.0).exp2();
        assert!(
            (f64::from(power(log)) - exact).abs() <= 1.0 + exact / 100.0,
            "{log}"
        );
    }
    for square in [1, 100, 1 << 16, 123_456, 1 << 30] {
        let exact = f64::from(square).sqrt();
        assert!(
            (f64::from(root(square)) - exact).abs() <= 1.0 + exact / 10.0,
            "{square}"
        );
    }
}
