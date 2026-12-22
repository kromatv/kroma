use std::fs::File;
use std::io::{Read, Seek, SeekFrom};

use anyhow::{bail, Result};

use super::boxes::{printable, Head};

pub(crate) struct TopBox {
    pub(crate) start: u64,
    pub(crate) head: Head,
}

pub(crate) fn top_level(file: &mut File) -> Result<Vec<TopBox>> {
    let end = file.seek(SeekFrom::End(0))?;
    let mut out = Vec::new();
    let mut at = 0u64;
    while at + 8 <= end {
        let head = read_head(file, at, end - at)?;
        let size = head.size;
        if !head.fits(end - at) {
            bail!(
                "the {} box at {at} runs past the end of the file",
                printable(head.kind)
            );
        }
        out.push(TopBox { start: at, head });
        at += size;
    }
    Ok(out)
}

fn read_head(file: &mut File, at: u64, remaining: u64) -> Result<Head> {
    let mut bytes = Vec::new();
    file.seek(SeekFrom::Start(at))?;
    Read::take(file, Head::MAX_BYTES).read_to_end(&mut bytes)?;
    Head::read(&bytes, remaining)
}

pub(crate) fn read_box(file: &mut File, top: &TopBox, limit: u64) -> Result<Vec<u8>> {
    let Head { kind, header, size } = top.head;
    if size > limit {
        bail!(
            "a {} box of {size} bytes is larger than this remuxer reads",
            printable(kind)
        );
    }
    let header = u64::from(header);
    file.seek(SeekFrom::Start(top.start + header))?;
    let mut body = vec![0u8; (size - header) as usize];
    file.read_exact(&mut body)?;
    Ok(body)
}

#[cfg(test)]
mod tests {
    use super::*;

    use crate::mp4::body::boxed;
    use crate::mp4::boxes::Kind;
    use crate::mp4::fixture::write_temp;

    fn found(bytes: &[u8]) -> Result<Vec<(Kind, u64, Vec<u8>)>> {
        let (_dir, mut file) = write_temp("boxes.mp4", bytes);
        top_level(&mut file)?
            .iter()
            .map(|top| {
                let body = read_box(&mut file, top, 64)?;
                Ok((top.head.kind, top.start, body))
            })
            .collect()
    }

    fn refusal(bytes: &[u8]) -> Option<String> {
        found(bytes).err().map(|error| error.to_string())
    }

    #[test]
    fn a_box_is_read_whatever_the_width_of_its_size() {
        let long = [&[0, 0, 0, 1][..], b"moof", &18u64.to_be_bytes(), &[3, 4]].concat();
        let last = [&[0, 0, 0, 0][..], b"mdat", &[5]].concat();
        let bytes = [&boxed(b"moov", &[&[1, 2]])[..], &long, &last].concat();

        let boxes = found(&bytes).unwrap();

        assert_eq!(
            boxes,
            vec![
                (*b"moov", 0, vec![1, 2]),
                (*b"moof", 10, vec![3, 4]),
                (*b"mdat", 28, vec![5]),
            ]
        );
    }

    #[test]
    fn a_box_running_past_the_end_of_the_file_is_refused() {
        let bytes = [boxed(b"ftyp", &[]), boxed(b"moov", &[&[1, 2]])].concat();

        let refusals = [refusal(&bytes), refusal(&bytes[..17])];

        let runs_past = "the moov box at 8 runs past the end of the file".to_string();
        assert_eq!(refusals, [None, Some(runs_past)]);
    }

    #[test]
    fn a_size_that_wraps_back_to_the_start_of_the_file_is_refused() {
        let wrapping = [&[0, 0, 0, 1][..], b"moov", &(u64::MAX - 7).to_be_bytes()].concat();
        let bytes = [boxed(b"ftyp", &[]), wrapping].concat();

        let refused = refusal(&bytes);

        let runs_past = "the moov box at 8 runs past the end of the file";
        assert_eq!(refused.as_deref(), Some(runs_past));
    }

    #[test]
    fn a_box_smaller_than_its_own_header_is_refused() {
        let small = [&[0, 0, 0, 7][..], b"moov"].concat();
        let long = [&[0, 0, 0, 1][..], b"moov", &15u64.to_be_bytes()].concat();

        let refusals = [refusal(&small), refusal(&long)];

        let runs_past = Some("the moov box at 0 runs past the end of the file".to_string());
        assert_eq!(refusals, [runs_past.clone(), runs_past]);
    }

    #[test]
    fn a_long_size_cut_by_the_end_of_the_file_is_refused() {
        let bytes = [&[0, 0, 0, 1][..], b"moov", &[0; 7]].concat();

        let refused = refusal(&bytes);

        assert_eq!(refused.as_deref(), Some("a box ends before its fields do"));
    }

    #[test]
    fn a_tail_too_short_to_be_a_box_is_left_alone() {
        let bytes = [&boxed(b"moov", &[])[..], &[0xff; 7]].concat();

        let boxes = found(&bytes).unwrap();

        assert_eq!(boxes, vec![(*b"moov", 0, Vec::new())]);
    }

    #[test]
    fn a_box_over_the_limit_is_refused() {
        let at_most = boxed(b"moov", &[&[0; 56]]);
        let over = boxed(b"moov", &[&[0; 57]]);

        let refusals = [refusal(&at_most), refusal(&over)];

        let larger = "a moov box of 65 bytes is larger than this remuxer reads".to_string();
        assert_eq!(refusals, [None, Some(larger)]);
    }
}
