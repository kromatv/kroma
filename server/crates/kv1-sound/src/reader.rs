/// Reads what a track of sound holds for the speakers it was made for.
pub(crate) trait Reader: Send {
    /// Adds the sound of a sample of the track to `sound`, a sample for each
    /// speaker after another, as loud as 16 bits can be. What is damaged is as long
    /// as it says, and silent.
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>);
}
