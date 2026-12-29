//! A page of sections as it is held for a viewer, with what was sent of it.

use std::ops::Deref;
use std::sync::{Arc, Mutex, PoisonError};

use anyhow::Result;

use crate::model::{CardSection, Section};
use crate::services::sent_json::SentJson;

use super::{Accepts, adapt};

const KEPT_FORMS: usize = 4;

type Drawn = (Option<Accepts>, Arc<SentJson>);

/// The sections of one page, and the cards already sent of it, which its next
/// visits are sent again for as long as the page itself is held.
#[derive(Default)]
pub struct Served {
    sections: Vec<Section>,
    drawn: Mutex<Vec<Drawn>>,
}

impl Served {
    /// The page as [`CardSection`]s, as a client that draws `accepts` can show
    /// them, or as they are without it. Written the first time it is asked for.
    pub fn cards(&self, accepts: Option<Accepts>) -> Result<Arc<SentJson>> {
        let mut drawn = self.drawn.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some((_, held)) = drawn.iter().find(|(asked, _)| *asked == accepts) {
            return Ok(Arc::clone(held));
        }
        let cards = cards_of(&self.sections, accepts.as_ref());
        let sent = Arc::new(SentJson::of(&cards)?);
        if drawn.len() == KEPT_FORMS {
            drawn.remove(0);
        }
        drawn.push((accepts, Arc::clone(&sent)));
        Ok(sent)
    }
}

impl From<Vec<Section>> for Served {
    fn from(sections: Vec<Section>) -> Self {
        Self { sections, drawn: Mutex::default() }
    }
}

impl Deref for Served {
    type Target = Vec<Section>;

    fn deref(&self) -> &Vec<Section> {
        &self.sections
    }
}

fn cards_of(sections: &[Section], accepts: Option<&Accepts>) -> Vec<CardSection> {
    match accepts {
        Some(accepts) => {
            let shown = adapt(sections, accepts).into_iter();
            shown.map(|section| CardSection::from(section.into_owned())).collect()
        }
        None => sections.iter().cloned().map(CardSection::from).collect(),
    }
}

#[cfg(test)]
mod tests;
