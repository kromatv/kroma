use kv1_shrink::{Effort, Room, Shrinker};

use super::Piece;
use crate::track::Sample;

impl Piece {
    /// Its pictures as they were read, or `None` where one was cut short.
    pub(crate) fn each_picture(&self) -> Option<Vec<&[u8]>> {
        let pictures = self.pictures.iter();
        pictures
            .map(|picture| self.read.get(picture.range()))
            .collect()
    }

    /// How many bytes its pictures have.
    pub(crate) fn weight(&self) -> usize {
        self.pictures.iter().map(|picture| picture.len).sum()
    }

    /// Makes its pictures smaller, all or none. Answers whether they are.
    pub(crate) fn shrink(&mut self, shrinker: &Shrinker, by: (&mut Room, Effort)) -> bool {
        let pictures = self.each_picture();
        let Some(smaller) = pictures.and_then(|pictures| shrinker.shrink(by, &pictures)) else {
            return false;
        };
        let mut at = 0;
        for (picture, smaller) in self.pictures.iter_mut().zip(&smaller) {
            let len = smaller.len();
            *picture = Sample {
                at,
                len,
                ..*picture
            };
            at += len;
        }
        self.shrunk = Some(smaller.concat());
        true
    }
}
