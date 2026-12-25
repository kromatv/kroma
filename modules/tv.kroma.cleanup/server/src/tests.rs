use kroma::prelude::*;
use serde_json::{json, Value};

mod bin;
mod house;
mod keeping;
mod matching;
mod removing;
mod returning;
mod rules;

use house::{House, ALIEN, PILOT, SECOND, THIRD};
