//! Intro / credits segment detection beyond the chapter titles the probe pass
//! reads (`infra::probe`). Episodes get the audio-fingerprint pass in `job`,
//! which aligns a season pairwise and reads the picture (`picture`) of the
//! endings the audio leaves in doubt; a film has no sibling to align against,
//! so `credits` reads its ending from the picture (`video`, `film_tail`) and its
//! chapter cut.

mod align;
pub mod credits;
mod decode;
mod episode;
pub mod film_tail;
pub mod fingerprint;
pub mod job;
pub mod kept;
mod picture;
mod season;
pub mod video;

fn fmt_ms(ms: u64) -> String {
    let secs = ms / 1000;
    format!("{}:{:02}", secs / 60, secs % 60)
}

#[cfg(test)]
mod test_support;
