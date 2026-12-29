use super::Writer;

// White letters of Arial, in the middle and at the bottom of the picture.
const LETTERS: [u8; 30] = [
    0, 0, 0, 0, 1, 0xFF, 0, 0, 0, 0xFF, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0x10, 0xFF,
    0xFF, 0xFF, 0xFF,
];

/// Text in the format every player of MP4 knows, one line at a time.
pub(super) fn text_entry(boxes: &mut Writer) {
    boxes.within(b"tx3g", |boxes| {
        boxes.zeros(6);
        boxes.u16(1);
        boxes.bytes(&LETTERS);
        boxes.within(b"ftab", |boxes| {
            boxes.u16(1);
            boxes.u16(1);
            boxes.u8(5);
            boxes.bytes(b"Arial");
        });
    });
}
