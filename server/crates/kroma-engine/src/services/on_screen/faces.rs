//! How the core uses the `faces` point: a module is handed pictures and nothing else,
//! and says which faces are in each.

use std::path::Path;

use anyhow::{Context, Result, anyhow, ensure};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::point::{Allowance, Point};

/// The bare point the core asks for the faces of a picture.
pub const POINT: &str = "faces";

/// The most pictures the core sends at once.
pub const AT_ONCE: usize = 16;

const READING: Allowance = Allowance {
    seconds: 300,
    bytes: 8 * 1024 * 1024,
};

/// The module answering the `faces` point.
pub struct Faces(Point);

/// A face in a picture, its size in fractions of it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Face {
    pub width: f32,
    pub height: f32,
    pub vector: Vec<f32>,
}

/// What the module answering says of its vectors.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Model {
    #[serde(rename = "model")]
    pub name: String,
    /// The cosine above which two faces are one person.
    pub alike: f32,
}

impl Faces {
    pub fn new(point: Point) -> Self {
        Self(point)
    }

    /// The model that reads faces, or `None` when no module does.
    pub fn model(&self) -> Option<Model> {
        let model: Option<Model> = self.0.call("meta", &json!({}));
        model.filter(|model| !model.name.is_empty() && model.alike > 0.0)
    }

    /// The faces of each of `pictures`, JPEG files, in their order. No more than
    /// [`AT_ONCE`].
    pub fn read<P: AsRef<Path>>(&self, pictures: &[P]) -> Result<Vec<Vec<Face>>> {
        let encoded = pictures.iter().map(|picture| encoded(picture.as_ref()));
        let pictures = encoded.collect::<Result<Vec<String>>>()?;
        let module = self.0.answering().into_iter().next().context("no module reads faces")?;
        let answer = self
            .0
            .bytes_from(&module, "read", &json!({ "pictures": pictures }), READING)
            .map_err(|silence| anyhow!("{module} read no faces: {silence:?}"))?;
        let faces: Vec<Vec<Face>> = serde_json::from_slice(&answer)?;
        ensure!(faces.len() == pictures.len(), "{module} answered for {} pictures of {}", faces.len(), pictures.len());
        Ok(faces)
    }
}

fn encoded(picture: &Path) -> Result<String> {
    Ok(STANDARD.encode(std::fs::read(picture)?))
}

#[cfg(test)]
mod tests;
