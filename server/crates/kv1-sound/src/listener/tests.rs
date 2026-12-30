use super::*;
use crate::dolby;

const SIX_TONES: &[u8] = include_bytes!("../dolby/decoder/six-tones.ac3");
const BLOCK: usize = 896;

#[test]
fn each_block_is_given_as_its_reader_plays_it_for_two_speakers() {
    let stream = Stream::Dolby(dolby::Stream::of(&SIX_TONES[..BLOCK]).expect("AC-3"));
    let mut reader = stream.reader(Form::Stereo);
    let mut listener = Listener::new(&stream);

    for block in SIX_TONES.chunks(BLOCK) {
        let mut played = Vec::new();
        reader.read(block, &mut played);
        let given = listener.hear(block);

        assert_eq!(given.len(), 2 * stream.lasting() as usize);
        assert_eq!(given.len(), played.len());
        assert!(given.iter().any(|sample| *sample != 0));
        let near = |(given, played): (&i16, &f32)| (f32::from(*given) - played).abs() <= 0.5;
        assert!(given.iter().zip(&played).all(near));
    }
}
