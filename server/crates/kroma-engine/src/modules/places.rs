//! How the admin arranged what modules add to each place in the app: the
//! modules shown first, in order, and the ones hidden.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::db::Pool;
use crate::services::settings::Settings;

/// The setting that holds every place's arrangement.
pub const PLACES_KEY: &str = "modulePlaces";

/// How the admin arranged one place: the modules in `order` come first, in
/// that order, and a module in `hidden` adds nothing there.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Arrangement {
    #[serde(default)]
    pub order: Vec<String>,
    #[serde(default)]
    pub hidden: Vec<String>,
}

/// Every place the admin arranged, by place key: a slot's name, or `home-row`
/// for the rows modules add to the home page.
pub type Arrangements = BTreeMap<String, Arrangement>;

impl Arrangement {
    /// Whether `module` adds anything to this place.
    pub fn shows(&self, module: &str) -> bool {
        !self.hidden.iter().any(|hidden| hidden == module)
    }

    /// Where the admin put `module`, or `None` for a module left in the
    /// default order.
    pub fn rank(&self, module: &str) -> Option<usize> {
        self.order.iter().position(|ordered| ordered == module)
    }

    /// `items` less what a hidden module adds, the ones of the modules the
    /// admin ordered first, in that order, then the rest as they came.
    pub fn arrange<T>(&self, items: Vec<T>, module_of: impl Fn(&T) -> &str) -> Vec<T> {
        arranged(items, |item| (self, module_of(item)))
    }

    fn is_default(&self) -> bool {
        self.order.is_empty() && self.hidden.is_empty()
    }
}

/// Where the admin put one module in one place: its rank among the modules
/// they ordered, and whether they hid it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Placing {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rank: Option<usize>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub hidden: bool,
}

/// Where the admin put `module`, by place key, for the places that move or
/// hide it.
pub fn placings(places: &Arrangements, module: &str) -> BTreeMap<String, Placing> {
    places
        .iter()
        .filter_map(|(place, arrangement)| {
            let placing = Placing {
                rank: arrangement.rank(module),
                hidden: !arrangement.shows(module),
            };
            (placing.rank.is_some() || placing.hidden).then(|| (place.clone(), placing))
        })
        .collect()
}

/// `items` from several places, each arranged as the admin arranged its
/// place. `placed` names an item's place and module.
pub fn arrange_places<T>(
    items: Vec<T>,
    places: &Arrangements,
    placed: impl Fn(&T) -> (&str, &str),
) -> Vec<T> {
    let default = Arrangement::default();
    arranged(items, |item| {
        let (place, module) = placed(item);
        (places.get(place).unwrap_or(&default), module)
    })
}

fn arranged<'a, T>(
    items: Vec<T>,
    placed: impl for<'t> Fn(&'t T) -> (&'a Arrangement, &'t str),
) -> Vec<T> {
    let mut kept: Vec<T> = items
        .into_iter()
        .filter(|item| {
            let (arrangement, module) = placed(item);
            arrangement.shows(module)
        })
        .collect();
    kept.sort_by_key(|item| {
        let (arrangement, module) = placed(item);
        arrangement.rank(module).unwrap_or(usize::MAX)
    });
    kept
}

/// What the admin arranged. A place or a list that is not the right shape
/// reads as the default order with nothing hidden, and an id that is not a
/// string is skipped.
pub fn arrangements(settings: &Settings) -> Arrangements {
    let Value::Object(places) = settings.get(PLACES_KEY) else {
        return Arrangements::new();
    };
    places
        .into_iter()
        .map(|(place, value)| (place, read(&value)))
        .collect()
}

/// The admin's arrangement of one place: the default order with nothing
/// hidden when they set none.
pub fn arrangement(settings: &Settings, place: &str) -> Arrangement {
    arrangements(settings).remove(place).unwrap_or_default()
}

/// Replaces every place's arrangement. A place in the default order with
/// nothing hidden is not kept.
pub fn set_arrangements(settings: &Settings, pool: &Pool, places: &Arrangements) {
    let kept: Arrangements = places
        .iter()
        .filter(|(_, arrangement)| !arrangement.is_default())
        .map(|(place, arrangement)| (place.clone(), arrangement.clone()))
        .collect();
    settings.update_json(pool, PLACES_KEY, |_| json!(kept));
}

fn read(value: &Value) -> Arrangement {
    Arrangement {
        order: ids(value.get("order")),
        hidden: ids(value.get("hidden")),
    }
}

fn ids(list: Option<&Value>) -> Vec<String> {
    list.and_then(Value::as_array)
        .map(|ids| ids.iter().filter_map(Value::as_str).map(str::to_string).collect())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests;
