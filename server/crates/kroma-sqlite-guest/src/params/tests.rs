use super::*;

const ONE_AND_A: [Value; 2] = [Value::Integer(1), Value::Null];

fn values(params: impl Params) -> Vec<Value> {
    params.values().unwrap()
}

#[test]
fn a_statement_without_parameters_binds_nothing_however_it_is_spelled() {
    let none: &[&(dyn ToSql + Send + Sync); 0] = &[];
    let spelled = [
        values(()),
        values(none),
        values(*none),
        values(crate::params![]),
    ];

    for bound in spelled {
        assert!(bound.is_empty());
    }
}

#[test]
fn parameters_bind_in_the_order_they_are_written() {
    let listed: &[Option<i64>; 2] = &[Some(1), None];
    let spelled = [
        values((1, None::<i64>)),
        values(listed),
        values(*listed),
        values(crate::params![1, None::<i64>]),
        values(params_from_iter([Some(1), None])),
    ];

    for bound in spelled {
        assert_eq!(bound, ONE_AND_A);
    }
}

#[test]
fn one_parameter_that_does_not_convert_refuses_them_all() {
    let refused = (1, u64::MAX).values();

    assert!(refused.is_err());
}
