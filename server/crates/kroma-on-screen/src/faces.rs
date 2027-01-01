//! Which member of the cast each face of a film is. A face near one of their
//! portraits names them, and their surest faces in the film then stand beside the
//! portraits, so that they are known in the film's own light and make-up too.

const MARGIN: f32 = 0.05;
const NEAREST: usize = 3;
const ENOUGH_TO_LEARN: usize = 3;
const MOST_LEARNT: usize = 40;
const LEARNT_COSTS: f32 = 0.05;
const ALONE_COSTS: f32 = 0.10;

/// A face as the model describes it, and the picture of the film it is in.
#[derive(Debug, Clone, PartialEq)]
pub struct Face {
    pub picture: usize,
    pub vector: Vec<f32>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
struct Guess {
    actor: usize,
    near: f32,
}

struct Known<'v> {
    vector: &'v [f32],
    face: Option<usize>,
}

/// For each of `faces`, the actor it is by their place in `portraits`, or `None`
/// where no one is near enough. `alike` is how near two vectors of one person are for
/// the model. Nobody is in a picture twice.
pub fn named(portraits: &[Vec<Vec<f32>>], faces: &[Face], alike: f32) -> Vec<Option<usize>> {
    let mut gallery: Vec<Vec<Known<'_>>> = portraits.iter().map(|of| of.iter().map(portrait).collect()).collect();
    let first = guesses(&gallery, faces, alike);
    for (actor, known) in gallery.iter_mut().enumerate() {
        known.extend(learnt(actor, &first, faces));
    }
    let second = guesses(&gallery, faces, alike + LEARNT_COSTS);
    let both = second.into_iter().zip(first).map(|(grown, seed)| grown.or(seed));
    settled(both.collect(), faces, alike + ALONE_COSTS)
}

fn portrait(vector: &Vec<f32>) -> Known<'_> {
    Known { vector, face: None }
}

fn learnt<'v>(
    actor: usize,
    guesses: &[Option<Guess>],
    faces: &'v [Face],
) -> impl Iterator<Item = Known<'v>> {
    let mut theirs: Vec<(usize, f32)> = guesses
        .iter()
        .enumerate()
        .filter_map(|(at, guess)| guess.filter(|guess| guess.actor == actor).map(|guess| (at, guess.near)))
        .collect();
    theirs.sort_by(|a, b| b.1.total_cmp(&a.1));
    let most = if theirs.len() < ENOUGH_TO_LEARN { 0 } else { MOST_LEARNT };
    theirs.into_iter().take(most).map(|(at, _)| Known {
        vector: &faces[at].vector,
        face: Some(at),
    })
}

fn guesses(gallery: &[Vec<Known<'_>>], faces: &[Face], alike: f32) -> Vec<Option<Guess>> {
    faces.iter().enumerate().map(|(at, face)| guess(gallery, (at, face), alike)).collect()
}

fn guess(gallery: &[Vec<Known<'_>>], face: (usize, &Face), alike: f32) -> Option<Guess> {
    let mut near: Vec<Guess> = gallery
        .iter()
        .enumerate()
        .filter_map(|(actor, known)| Some(Guess { actor, near: nearness(known, face)? }))
        .collect();
    near.sort_by(|a, b| b.near.total_cmp(&a.near));
    let best = *near.first()?;
    let apart = near.get(1).is_none_or(|second| best.near - second.near > MARGIN);
    (best.near > alike && apart).then_some(best)
}

fn nearness(known: &[Known<'_>], (at, face): (usize, &Face)) -> Option<f32> {
    let others = known.iter().filter(|known| known.face != Some(at));
    let mut near: Vec<f32> = others.map(|known| cosine(known.vector, &face.vector)).collect();
    near.sort_by(|a, b| b.total_cmp(a));
    near.truncate(NEAREST);
    (!near.is_empty()).then(|| near.iter().sum::<f32>() / near.len() as f32)
}

fn settled(mut guesses: Vec<Option<Guess>>, faces: &[Face], alone: f32) -> Vec<Option<usize>> {
    for at in 0..guesses.len() {
        let Some(guess) = guesses[at] else { continue };
        let theirs = || same_actor(&guesses, guess.actor).filter(|&(other, _)| other != at);
        let twice = theirs()
            .filter(|&(other, _)| faces[other].picture == faces[at].picture)
            .any(|(other, near)| (near, at) > (guess.near, other));
        let once = theirs().next().is_none() && guess.near <= alone;
        if twice || once {
            guesses[at] = None;
        }
    }
    guesses.into_iter().map(|guess| guess.map(|guess| guess.actor)).collect()
}

fn same_actor(guesses: &[Option<Guess>], actor: usize) -> impl Iterator<Item = (usize, f32)> {
    let known = guesses.iter().enumerate().filter_map(|(at, guess)| Some((at, (*guess)?)));
    known.filter(move |(_, guess)| guess.actor == actor).map(|(at, guess)| (at, guess.near))
}

fn cosine(a: &[f32], b: &[f32]) -> f32 {
    let dot = |a: &[f32], b: &[f32]| a.iter().zip(b).map(|(a, b)| a * b).sum::<f32>();
    let long = (dot(a, a) * dot(b, b)).sqrt();
    if long > 0.0 { dot(a, b) / long } else { 0.0 }
}

#[cfg(test)]
mod tests;
