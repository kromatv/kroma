use crate::model::User;

use super::{Filed, Filing, Granted, Grants};

pub(super) fn user() -> User {
    crate::test_support::test_user("u1", vec![])
}

pub(super) fn granted() -> Granted {
    Granted {
        token: "tok".into(),
        access_token: "acc".into(),
        user: user(),
    }
}

pub(super) fn grants() -> Grants<&'static str> {
    Grants::new(300, 4, 4)
}

pub(super) fn seq_mint() -> impl FnMut() -> String {
    let mut n = 0;
    move || {
        n += 1;
        format!("h{n}")
    }
}

impl Filing for &'static str {
    type Scope = &'static str;

    fn scope(&self) -> &'static str {
        self
    }
}

pub(super) fn file<M: Filing>(
    g: &Grants<M>,
    meta: M,
    mint: impl FnMut() -> String,
) -> (String, String) {
    let Filed { handle, secret } = g.insert(meta, mint).filed.expect("room in the store");
    (handle, secret)
}

/// A device in a scope of its own naming: `(scope, device)`.
pub(super) type Scoped = (&'static str, &'static str);

impl Filing for Scoped {
    type Scope = &'static str;

    fn scope(&self) -> &'static str {
        self.0
    }

    fn replaces(&self, held: &Self) -> bool {
        self == held
    }
}
