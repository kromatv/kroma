use std::borrow::Cow;
use std::rc::Rc;
use std::sync::Arc;

use super::*;
use crate::Error;

fn bound(value: impl ToSql) -> Value {
    value_of(&value).unwrap()
}

fn text(value: &str) -> Value {
    Value::Text(value.to_string())
}

fn read<T: FromSql>(value: &Value) -> FromSqlResult<T> {
    T::column_result(value.into())
}

fn every_kind() -> [(Value, Type, &'static str); 5] {
    [
        (Value::Null, Type::Null, "Null"),
        (Value::Integer(1), Type::Integer, "Integer"),
        (Value::Real(1.5), Type::Real, "Real"),
        (text("a"), Type::Text, "Text"),
        (Value::Blob(vec![1]), Type::Blob, "Blob"),
    ]
}

#[test]
fn a_value_and_its_borrow_name_the_same_storage_class() {
    for (value, kind, name) in every_kind() {
        assert_eq!(value.data_type(), kind);
        assert_eq!(ValueRef::from(&value).data_type(), kind);
        assert_eq!(kind.to_string(), name);
    }
}

#[test]
fn a_borrowed_value_comes_back_as_the_value_it_borrowed() {
    for (value, _, _) in every_kind() {
        assert_eq!(Value::from(ValueRef::from(&value)), value);
        assert_eq!(read::<Value>(&value).unwrap(), value);
    }
}

#[test]
fn every_integer_type_binds_as_an_integer_and_reads_back() {
    macro_rules! round_trips {
        ($($t:ty),*) => {$(
            assert_eq!(bound(<$t>::MAX), Value::Integer(i64::try_from(<$t>::MAX).unwrap()));
            assert_eq!(read::<$t>(&bound(<$t>::MAX)).unwrap(), <$t>::MAX);
        )*};
    }

    round_trips!(i8, i16, i32, i64, isize, u8, u16, u32);
    assert_eq!(read::<u64>(&bound(7_u64)).unwrap(), 7);
    assert_eq!(read::<usize>(&bound(7_usize)).unwrap(), 7);
}

#[test]
fn an_integer_sqlite_cannot_hold_does_not_bind() {
    let refused = value_of(&u64::MAX);

    assert!(matches!(refused, Err(Error::ToSqlConversionFailure(_))));
}

#[test]
fn an_integer_that_does_not_fit_the_type_asked_for_is_out_of_range() {
    let negative = read::<u32>(&Value::Integer(-1));
    let large = read::<i8>(&Value::Integer(300));

    assert!(matches!(negative, Err(FromSqlError::OutOfRange(-1))));
    assert!(matches!(large, Err(FromSqlError::OutOfRange(300))));
}

#[test]
fn a_float_reads_from_a_real_and_from_an_integer() {
    assert_eq!(read::<f64>(&bound(1.5_f64)).unwrap(), 1.5);
    assert_eq!(read::<f32>(&bound(1.5_f32)).unwrap(), 1.5);
    assert_eq!(read::<f64>(&Value::Integer(2)).unwrap(), 2.0);
    assert!(matches!(
        read::<f64>(&text("1.5")),
        Err(FromSqlError::InvalidType)
    ));
}

#[test]
fn a_flag_is_an_integer_and_anything_but_zero_reads_as_set() {
    assert_eq!(bound(true), Value::Integer(1));
    assert_eq!(bound(false), Value::Integer(0));
    assert!(read::<bool>(&Value::Integer(2)).unwrap());
    assert!(!read::<bool>(&Value::Integer(0)).unwrap());
}

#[test]
fn text_binds_from_every_way_to_hold_it_and_reads_into_each() {
    let held: [&dyn ToSql; 7] = [
        &"a",
        &"a".to_string(),
        &Box::<str>::from("a"),
        &Arc::<str>::from("a"),
        &Rc::<str>::from("a"),
        &Cow::Borrowed("a"),
        &Some("a"),
    ];

    for way in held {
        assert_eq!(bound(way), text("a"));
    }
    assert_eq!(read::<String>(&text("a")).unwrap(), "a");
    assert_eq!(&*read::<Box<str>>(&text("a")).unwrap(), "a");
    assert_eq!(&*read::<Arc<str>>(&text("a")).unwrap(), "a");
}

#[test]
fn bytes_bind_as_a_blob_and_never_as_a_list_of_integers() {
    let held: [&dyn ToSql; 3] = [&vec![1_u8, 2], &[1_u8, 2], &[1_u8, 2].as_slice()];

    for way in held {
        assert_eq!(bound(way), Value::Blob(vec![1, 2]));
    }
    assert_eq!(read::<Vec<u8>>(&Value::Blob(vec![1, 2])).unwrap(), [1, 2]);
}

#[test]
fn nothing_binds_as_a_null_and_reads_back_as_none() {
    assert_eq!(bound(Null), Value::Null);
    assert_eq!(bound(None::<String>), Value::Null);
    assert_eq!(read::<Option<String>>(&Value::Null).unwrap(), None);
    assert_eq!(
        read::<Option<String>>(&text("a")).unwrap(),
        Some("a".to_string())
    );
}

#[test]
fn a_type_of_a_module_says_itself_what_it_binds() {
    enum Mark {
        Unread,
        Blank,
        Share(f64),
    }
    impl ToSql for Mark {
        fn to_sql(&self, a: Assign) -> crate::Result<()> {
            match self {
                Self::Unread => a.assign_null(),
                Self::Blank => a.assign_empty_text(),
                Self::Share(share) => a.assign_real(*share),
            }
        }
    }

    assert_eq!(bound(Mark::Unread), Value::Null);
    assert_eq!(bound(Mark::Blank), text(""));
    assert_eq!(bound(Mark::Share(0.5)), Value::Real(0.5));
}

#[test]
fn a_value_already_converted_binds_as_it_is() {
    assert_eq!(bound(text("a")), text("a"));
    assert_eq!(bound(ValueRef::Real(1.5)), Value::Real(1.5));
}

#[test]
fn a_plain_value_converts_into_the_value_that_holds_it() {
    let converted = [
        (Value::from(3_i32), Value::Integer(3)),
        (Value::from(true), Value::Integer(1)),
        (Value::from(1.5_f64), Value::Real(1.5)),
        (Value::from(1.5_f32), Value::Real(1.5)),
        (Value::from("a"), text("a")),
        (Value::from("a".to_string()), text("a")),
        (Value::from(vec![1_u8]), Value::Blob(vec![1])),
        (Value::from(Null), Value::Null),
        (Value::from(Some(3_i64)), Value::Integer(3)),
        (Value::from(None::<i64>), Value::Null),
    ];

    for (from, expected) in converted {
        assert_eq!(from, expected);
    }
}

#[test]
fn a_borrowed_value_is_read_only_as_what_it_is() {
    let number = ValueRef::Integer(3);
    let real = ValueRef::Real(1.5);
    let words = ValueRef::Text(b"a");
    let bytes = ValueRef::Blob(b"a");

    assert_eq!(number.as_i64().unwrap(), 3);
    assert_eq!(number.as_i64_or_null().unwrap(), Some(3));
    assert_eq!(ValueRef::Null.as_i64_or_null().unwrap(), None);
    assert_eq!(real.as_f64().unwrap(), 1.5);
    assert_eq!(words.as_str().unwrap(), "a");
    assert_eq!(bytes.as_blob().unwrap(), b"a");
    assert!(matches!(words.as_i64(), Err(FromSqlError::InvalidType)));
    assert!(matches!(
        words.as_i64_or_null(),
        Err(FromSqlError::InvalidType)
    ));
    assert!(matches!(number.as_f64(), Err(FromSqlError::InvalidType)));
    assert!(matches!(bytes.as_str(), Err(FromSqlError::InvalidType)));
    assert!(matches!(words.as_blob(), Err(FromSqlError::InvalidType)));
}

#[test]
fn text_that_is_not_utf8_reads_as_an_error_and_not_as_mangled_text() {
    let mangled = ValueRef::Text(&[0xff]);

    let read = String::column_result(mangled);

    assert!(matches!(read, Err(FromSqlError::Other(_))));
}

#[test]
fn a_conversion_error_says_why() {
    let said = [
        (FromSqlError::InvalidType, "invalid type"),
        (FromSqlError::OutOfRange(300), "value 300 out of range"),
        (FromSqlError::Other("not a date".into()), "not a date"),
    ];

    for (error, text) in said {
        assert_eq!(error.to_string(), text);
    }
}
