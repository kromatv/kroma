/// What works on a film for a player.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum VideoEngine {
    #[default]
    Ffmpeg,
    /// [`kv1`], in this process, and ffmpeg for what it does not know how to do.
    Kv1,
}
