use kroma_module_wire::{LibraryScope, Permission};

use crate::User;

impl User {
    /// An account for a test: `ana`, holding no permission.
    pub fn fixture() -> Self {
        Self::from(kroma_module_wire::User {
            id: "ana".into(),
            email: "ana@example.org".into(),
            username: "ana".into(),
            avatar_url: None,
            language: None,
            audio_language: None,
            subtitle_language: None,
            permissions: Vec::new(),
            libraries: LibraryScope::All,
            created_at: "2026-01-01T00:00:00Z".into(),
            has_pin: false,
        })
    }

    /// This account, holding `permission` too.
    pub fn with(self, permission: Permission) -> Self {
        let mut user = self.into_inner();
        user.permissions.push(permission);
        Self::from(user)
    }

    /// This account under another id and username, for a test with two people.
    pub fn named(self, name: &str) -> Self {
        let mut user = self.into_inner();
        user.id = name.into();
        user.username = name.into();
        user.email = format!("{name}@example.org");
        Self::from(user)
    }
}
