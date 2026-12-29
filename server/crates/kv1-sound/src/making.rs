use crate::form::Form;
use crate::leveller::Levels;

/// How the sound of a film is made into another form. A [`Form`] alone is one
/// whose sound stays as loud as it is.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Making {
    /// What it is made into.
    pub form: Form,
    /// How it is held down, where it is.
    pub levels: Option<Levels>,
    /// How loud speech is in it, in LUFS. The sound is not changed by it: a home
    /// cinema is told, and plays every film with speech as loud. It plays as it is
    /// what says nothing.
    pub speech: Option<f64>,
}

impl From<Form> for Making {
    fn from(form: Form) -> Self {
        Self {
            form,
            levels: None,
            speech: None,
        }
    }
}
