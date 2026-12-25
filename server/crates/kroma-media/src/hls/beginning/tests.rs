use super::*;

fn names(playlist: &str) -> Vec<(f64, String)> {
    parts_of(playlist)
        .into_iter()
        .map(|(seconds, part)| (seconds, part.name()))
        .collect()
}

#[test]
fn the_beginning_ends_where_the_playlist_no_longer_lists_parts() {
    let playlist = "#EXTM3U\n\
        #EXTINF:0.500000,\nseg_00000.0of2.m4s\n\
        #EXTINF:0.500000,\nseg_00000.1of2.m4s\n\
        #EXTINF:1.000000,\nseg_00001-00003.m4s\n\
        #EXTINF:1.000000,\nseg_00004.0of1.m4s\n";

    assert_eq!(
        names(playlist),
        [
            (0.5, "seg_00000.0of2.m4s".to_string()),
            (0.5, "seg_00000.1of2.m4s".to_string()),
        ]
    );
}
