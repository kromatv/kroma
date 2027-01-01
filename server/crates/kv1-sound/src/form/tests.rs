use super::*;

#[test]
fn only_the_rates_every_player_reads_are_taken() {
    let taken = |form: Form| [22_050, 32_000, 44_100, 48_000, 96_000].map(|rate| form.takes(rate));

    assert_eq!(taken(Form::Stereo), [false, false, true, true, false]);
    assert_eq!(taken(Form::Cinema), [false, false, false, true, false]);
    assert_eq!(taken(Form::Room), taken(Form::Stereo));
}

#[test]
fn a_decoder_is_told_what_it_is_given() {
    assert_eq!(Form::Stereo.config(48_000), [0x11, 0x90]);
    assert_eq!(Form::Stereo.config(44_100), [0x12, 0x10]);
    assert_eq!(Form::Cinema.config(48_000), [0x10, 0x3E, 0x40]);
    assert_eq!(Form::Room.config(48_000), [0x11, 0xB0]);
    assert_eq!(Form::Room.config(44_100), [0x12, 0x30]);
}

#[test]
fn a_frame_lasts_as_long_as_its_kind_says() {
    let forms = [Form::Stereo, Form::Cinema, Form::Room];

    let told = forms.map(|form| (form.step(), form.channels(), form.pace()));

    assert_eq!(
        told,
        [(1024, 2, 192_000), (1536, 6, 640_000), (1024, 6, 448_000)]
    );
}
