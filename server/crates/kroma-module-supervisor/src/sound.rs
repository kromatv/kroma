use std::sync::Arc;

use kroma_media::VideoEngine;

use crate::Supervisor;

/// What decodes the sound a module asks for, read at each track it asks for.
pub type SoundEngine = Arc<dyn Fn() -> VideoEngine + Send + Sync>;

impl Supervisor {
    /// Decode the sound of every module started from here on with what `engine` says,
    /// and not always with ffmpeg. Set once: a later call changes nothing.
    pub fn decode_sound_with(&self, engine: SoundEngine) {
        let _ = self.sound_engine.set(engine);
    }

    pub(crate) fn sound_engine(&self) -> SoundEngine {
        let engine = self.sound_engine.get().cloned();
        engine.unwrap_or_else(|| Arc::new(|| VideoEngine::Ffmpeg))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::supervisor;

    #[test]
    fn ffmpeg_decodes_until_the_server_says_what_does() {
        let dir = kroma_testing::temp_dir("sound-engine");
        let supervisor = supervisor(dir.path());

        let before = supervisor.sound_engine()();
        supervisor.decode_sound_with(Arc::new(|| VideoEngine::Kv1));

        assert_eq!(before, VideoEngine::Ffmpeg);
        assert_eq!(supervisor.sound_engine()(), VideoEngine::Kv1);
    }
}
