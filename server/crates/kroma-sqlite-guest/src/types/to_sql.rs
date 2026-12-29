use std::borrow::Cow;
use std::rc::Rc;
use std::sync::Arc;

use super::{Value, ValueRef};
use crate::Result;

/// A NULL to bind.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Null;

/// Where a [`ToSql`] puts its value.
pub struct Assign<'v>(&'v mut Value);

impl Assign<'_> {
    pub fn assign_null(self) -> Result<()> {
        self.set(Value::Null)
    }

    pub fn assign_int(self, i: i64) -> Result<()> {
        self.set(Value::Integer(i))
    }

    pub fn assign_real(self, r: f64) -> Result<()> {
        self.set(Value::Real(r))
    }

    pub fn assign_empty_text(self) -> Result<()> {
        self.set(Value::Text(String::new()))
    }

    pub fn assign_transient_text<T: AsRef<str>>(self, s: T) -> Result<()> {
        self.set(Value::from(s.as_ref()))
    }

    pub fn assign_transient_blob<T: AsRef<[u8]>>(self, b: T) -> Result<()> {
        self.set(Value::Blob(b.as_ref().to_vec()))
    }

    fn set(self, value: Value) -> Result<()> {
        *self.0 = value;
        Ok(())
    }
}

/// Anything that binds to a statement parameter.
pub trait ToSql {
    fn to_sql(&self, a: Assign) -> Result<()>;
}

pub(crate) fn value_of<T: ToSql + ?Sized>(param: &T) -> Result<Value> {
    let mut value = Value::Null;
    param.to_sql(Assign(&mut value))?;
    Ok(value)
}

macro_rules! lossless_into_value {
    ($($t:ty),*) => {$(
        impl From<$t> for Value {
            fn from(value: $t) -> Self {
                Self::Integer(i64::from(value))
            }
        }
    )*};
}
lossless_into_value!(i8, i16, i32, u8, u16, u32, bool, i64);

impl From<f64> for Value {
    fn from(value: f64) -> Self {
        Self::Real(value)
    }
}

impl From<f32> for Value {
    fn from(value: f32) -> Self {
        Self::Real(f64::from(value))
    }
}

impl From<String> for Value {
    fn from(value: String) -> Self {
        Self::Text(value)
    }
}

impl From<&str> for Value {
    fn from(value: &str) -> Self {
        Self::Text(value.to_string())
    }
}

impl From<Vec<u8>> for Value {
    fn from(value: Vec<u8>) -> Self {
        Self::Blob(value)
    }
}

impl From<Null> for Value {
    fn from(_: Null) -> Self {
        Self::Null
    }
}

impl<T: Into<Value>> From<Option<T>> for Value {
    fn from(value: Option<T>) -> Self {
        value.map_or(Self::Null, Into::into)
    }
}

macro_rules! to_sql_by_value {
    ($($t:ty),*) => {$(
        impl ToSql for $t {
            fn to_sql(&self, a: Assign) -> Result<()> {
                a.set(Value::from(*self))
            }
        }
    )*};
}
to_sql_by_value!(
    i8,
    i16,
    i32,
    i64,
    u8,
    u16,
    u32,
    bool,
    f32,
    f64,
    Null,
    ValueRef<'_>
);

macro_rules! to_sql_checked {
    ($($t:ty),*) => {$(
        impl ToSql for $t {
            fn to_sql(&self, a: Assign) -> Result<()> {
                let value = i64::try_from(*self)
                    .map_err(|error| crate::Error::ToSqlConversionFailure(Box::new(error)))?;
                a.assign_int(value)
            }
        }
    )*};
}
to_sql_checked!(u64, usize, isize);

impl ToSql for str {
    fn to_sql(&self, a: Assign) -> Result<()> {
        a.assign_transient_text(self)
    }
}

impl ToSql for String {
    fn to_sql(&self, a: Assign) -> Result<()> {
        a.assign_transient_text(self)
    }
}

impl ToSql for [u8] {
    fn to_sql(&self, a: Assign) -> Result<()> {
        a.assign_transient_blob(self)
    }
}

impl ToSql for Vec<u8> {
    fn to_sql(&self, a: Assign) -> Result<()> {
        a.assign_transient_blob(self)
    }
}

impl<const N: usize> ToSql for [u8; N] {
    fn to_sql(&self, a: Assign) -> Result<()> {
        a.assign_transient_blob(self)
    }
}

impl ToSql for Value {
    fn to_sql(&self, a: Assign) -> Result<()> {
        a.set(self.clone())
    }
}

impl<T: ToSql> ToSql for Option<T> {
    fn to_sql(&self, a: Assign) -> Result<()> {
        match self {
            Some(value) => value.to_sql(a),
            None => a.assign_null(),
        }
    }
}

macro_rules! to_sql_by_reference {
    ($($t:ty),*) => {$(
        impl<T: ToSql + ?Sized> ToSql for $t {
            fn to_sql(&self, a: Assign) -> Result<()> {
                (**self).to_sql(a)
            }
        }
    )*};
}
to_sql_by_reference!(&T, Box<T>, Arc<T>, Rc<T>);

impl<T: ToSql + ToOwned + ?Sized> ToSql for Cow<'_, T> {
    fn to_sql(&self, a: Assign) -> Result<()> {
        self.as_ref().to_sql(a)
    }
}
