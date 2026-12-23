use super::*;
use crate::Failure;

fn invalid_utf8() -> std::str::Utf8Error {
    std::str::from_utf8(&[0xff_u8][..]).unwrap_err()
}

fn other(message: &str) -> Box<dyn std::error::Error + Send + Sync> {
    message.into()
}

#[test]
fn a_failure_code_carries_the_name_rusqlite_gives_it() {
    let named_by_both = [
        2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 17, 18, 19, 20, 21, 23, 99,
    ];

    for code in named_by_both {
        let ours = ffi::Error::new(code);
        let theirs = real_rusqlite::ffi::Error::new(code);

        assert_eq!(
            format!("{:?}", ours.code),
            format!("{:?}", theirs.code),
            "code {code}"
        );
    }
}

#[test]
fn an_extended_code_is_named_after_its_primary_one_and_kept_whole() {
    let unique = ffi::Error::new(ffi::SQLITE_CONSTRAINT_UNIQUE);
    let primary_key = ffi::Error::new(ffi::SQLITE_CONSTRAINT_PRIMARYKEY);

    assert_eq!(unique.code, ErrorCode::ConstraintViolation);
    assert_eq!(unique.extended_code, 2067);
    assert_eq!(primary_key.code, ErrorCode::ConstraintViolation);
    assert_eq!(primary_key.extended_code, 1555);
}

#[test]
fn a_host_failure_keeps_its_code_and_its_message() {
    let error = Error::from(Failure {
        code: 5,
        message: "database is locked".to_string(),
    });

    assert_eq!(error.sqlite_error_code(), Some(ErrorCode::DatabaseBusy));
    assert_eq!(error.to_string(), "database is locked (code 5)");
}

#[test]
fn an_error_the_database_did_not_raise_has_no_code() {
    assert!(Error::QueryReturnedNoRows.sqlite_error().is_none());
    assert!(Error::InvalidQuery.sqlite_error_code().is_none());
}

#[test]
fn every_error_says_what_went_wrong_and_where() {
    let said = [
        (
            Error::SqliteFailure(ffi::Error::new(11), None),
            "sqlite error 11",
        ),
        (Error::QueryReturnedNoRows, "Query returned no rows"),
        (
            Error::QueryReturnedMoreThanOneRow,
            "Query returned more than one row",
        ),
        (Error::InvalidColumnIndex(4), "Invalid column index: 4"),
        (
            Error::InvalidColumnName("size".to_string()),
            "Invalid column name: size",
        ),
        (
            Error::InvalidColumnType(1, "size".to_string(), Type::Text),
            "Invalid column type Text at index: 1, name: size",
        ),
        (
            Error::IntegralValueOutOfRange(2, 300),
            "Integer 300 out of range at index 2",
        ),
        (
            Error::FromSqlConversionFailure(3, Type::Blob, other("not a date")),
            "Conversion error from type Blob at index: 3, not a date",
        ),
        (
            Error::ToSqlConversionFailure(other("too large")),
            "too large",
        ),
        (
            Error::Utf8Error(5, invalid_utf8()),
            "Invalid UTF-8 at index 5: invalid utf-8 sequence of 1 bytes from index 0",
        ),
        (Error::InvalidQuery, "Query is not read-only"),
        (
            Error::InvalidParameterCount(1, 2),
            "Wrong number of parameters: 1, expected 2",
        ),
    ];

    for (error, text) in said {
        assert_eq!(error.to_string(), text);
    }
}

#[test]
fn a_column_that_would_not_convert_becomes_the_error_that_names_it() {
    let mistyped = of_conversion(FromSqlError::InvalidType, 1, "size", Type::Text);
    let too_large = of_conversion(FromSqlError::OutOfRange(300), 2, "id", Type::Integer);
    let unreadable = of_conversion(FromSqlError::Other(other("odd")), 3, "raw", Type::Blob);

    assert!(matches!(mistyped, Error::InvalidColumnType(1, name, Type::Text) if name == "size"));
    assert!(matches!(too_large, Error::IntegralValueOutOfRange(2, 300)));
    assert!(matches!(
        unreadable,
        Error::FromSqlConversionFailure(3, Type::Blob, _)
    ));
}

#[test]
fn optional_hides_nothing_but_a_missing_row() {
    let found = Ok(7).optional();
    let missing = Err::<i64, _>(Error::QueryReturnedNoRows).optional();
    let broken = Err::<i64, _>(Error::InvalidQuery).optional();

    assert_eq!(found.unwrap(), Some(7));
    assert_eq!(missing.unwrap(), None);
    assert!(matches!(broken, Err(Error::InvalidQuery)));
}
