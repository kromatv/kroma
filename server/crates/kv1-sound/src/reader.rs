/// Reads what a track of sound holds into a left and a right channel.
pub(crate) trait Reader: Send {
    /// Adds the sound of a sample of the track to `sound`, a left and a right
    /// sample after another, as loud as 16 bits can be. What is damaged is as long
    /// as it says, and silent.
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>);
}
