use super::super::devices::{BY_TRUST, NVENC, QSV, SOFTWARE, V4L2M2M, VAAPI, VIDEOTOOLBOX};
use super::*;
use crate::hls::software::Effort;

const FULL_HD: (u32, u32) = (1920, 1080);

fn on(accel: HwAccel, codec: LightCodec) -> Light {
    let pipeline = Pipeline {
        accel,
        effort: Effort::Quality,
    };
    Light::on(pipeline, codec, FULL_HD)
}

fn line(args: &[String]) -> String {
    args.join(" ")
}

#[test]
fn an_intel_chip_reads_fits_and_encodes_the_film_in_its_own_memory() {
    let light = on(VAAPI, LightCodec::Hevc);

    assert!(line(&light.input_args()).starts_with("-hwaccel vaapi"));
    assert_eq!(
        line(&light.output_args(None)),
        "-vf scale_vaapi=w=1280:h=720:force_original_aspect_ratio=decrease:force_divisible_by=2:format=nv12 \
         -c:v hevc_vaapi -compression_level 7 -b:v 1300000 -maxrate 2600000 -bufsize 5200000 -g 120 -tag:v hvc1"
    );
}

#[test]
fn a_picture_is_held_to_a_quality_where_a_part_of_the_chip_may_do_nothing_else() {
    let light = on(VAAPI, LightCodec::H264).held_to(29).unwrap();

    let args = line(&light.output_args(None));

    assert_eq!(light.quality(), Some(29));
    assert!(
        args.ends_with(
            "-c:v h264_vaapi -low_power 1 -rc_mode CQP -i_qfactor 0.001 -i_qoffset 25 -qp 29 -g 120"
        ),
        "{args}"
    );
    assert_eq!(on(VAAPI, LightCodec::Hevc).held_to(29), None);
    assert_eq!(on(SOFTWARE, LightCodec::H264).held_to(29), None);
}

#[test]
fn a_film_the_chip_cannot_read_is_read_by_the_cpu_and_handed_to_it() {
    for accel in [VAAPI, QSV] {
        let light = on(accel, LightCodec::H264).read_by_the_cpu().unwrap();

        assert_eq!(
            light.input_args(),
            accel.device().probe_input_args(),
            "{accel:?}"
        );
        let args = line(&light.output_args(None));
        assert!(args.starts_with("-vf scale=w=1280:h=720"), "{args}");
        assert!(args.contains(",format=nv12,hwupload -c:v h264_"), "{args}");
        assert!(!args.contains("-pix_fmt"), "{args}");
        assert_eq!(light.read_by_the_cpu(), None);
    }
}

#[test]
fn a_chip_that_takes_pictures_from_memory_gets_eight_bits() {
    let cards = [
        on(VIDEOTOOLBOX, LightCodec::Hevc),
        on(V4L2M2M, LightCodec::H264),
        on(NVENC, LightCodec::Hevc).read_by_the_cpu().unwrap(),
    ];

    for light in cards {
        let args = line(&light.output_args(None));

        assert!(args.contains("-vf scale=w=1280"), "{args}");
        assert!(args.contains("-pix_fmt yuv420p"), "{args}");
    }
    assert!(!line(&on(NVENC, LightCodec::Hevc).output_args(None)).contains("-pix_fmt"));
}

#[test]
fn a_picture_smaller_than_the_box_is_not_blown_up() {
    let pipeline = Pipeline {
        accel: VAAPI,
        effort: Effort::Quality,
    };

    let light = Light::on(pipeline, LightCodec::H264, (720, 576));

    let args = line(&light.output_args(None));
    assert!(args.contains("scale_vaapi=w=720:h=576"), "{args}");
}

#[test]
fn only_h265_is_tagged_for_apple_decoders() {
    let tagged = [LightCodec::Hevc, LightCodec::H264]
        .map(|codec| line(&on(VAAPI, codec).output_args(None)).contains("-tag:v hvc1"));

    assert_eq!(tagged, [true, false]);
}

#[test]
fn a_film_is_made_light_on_a_chip_and_in_a_codec_the_client_plays() {
    let codec_on = |accel, plays: &[&str]| {
        let pipeline = Pipeline {
            accel,
            effort: Effort::Quality,
        };
        let chosen = Light::chosen(pipeline, FULL_HD, |codec| plays.contains(&codec));
        chosen.map(|light| light.codec())
    };

    assert_eq!(codec_on(SOFTWARE, &["hevc", "h264"]), None);
    assert_eq!(codec_on(V4L2M2M, &["hevc", "h264"]), Some(LightCodec::H264));
    assert_eq!(codec_on(VAAPI, &["h264"]), Some(LightCodec::H264));
    assert_eq!(codec_on(VAAPI, &["vp9"]), None);
}

#[test]
fn the_time_is_told_apart_by_chip_codec_and_size_of_the_source() {
    let pipeline = Pipeline {
        accel: VAAPI,
        effort: Effort::Quality,
    };
    let of = |source| Light::on(pipeline, LightCodec::Hevc, source).kind();

    assert_eq!(of(FULL_HD), "vaapi-hevc-full-hd");
    assert_eq!(of((3840, 2160)), "vaapi-hevc-large");
}

#[test]
fn h265_weighs_less_than_h264_on_every_chip_that_has_it() {
    assert!(LightCodec::Hevc.bits_per_second() < LightCodec::H264.bits_per_second());
    for accel in BY_TRUST {
        let named = LightCodec::Hevc.encoder_of(accel);

        assert!(
            named.is_none_or(|encoder| encoder.starts_with("hevc_")),
            "{accel:?}"
        );
    }
}
