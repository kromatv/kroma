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
fn an_encoder_with_no_h265_is_not_asked_for_any() {
    assert!(!encodes_hevc(V4L2M2M));
    assert!(!encodes_hevc(SOFTWARE));
    assert!(makes(V4L2M2M, LightCodec::H264));
}

#[test]
fn a_chip_has_h265_when_it_makes_ten_seconds_of_it_in_two() {
    let encodes = run_capturing(trial(VAAPI), TRIAL_TIME).is_ok();

    assert_eq!(encodes_hevc(VAAPI), encodes);
    assert_eq!(makes(VAAPI, LightCodec::Hevc), encodes);
}

#[test]
fn the_h265_trial_is_ten_seconds_of_a_moving_picture() {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-v", "error", "-nostdin"])
        .args(input::generated(TRIAL_SOURCE))
        .args(["-frames:v", TRIAL_FRAMES, "-f", "framemd5", "-"]);

    let printed = String::from_utf8(cmd.output().unwrap().stdout).unwrap();
    let pictures: Vec<&str> = printed
        .lines()
        .filter(|line| !line.starts_with('#'))
        .filter_map(|line| line.rsplit(' ').next())
        .collect();

    assert_eq!(pictures.len(), 240);
    assert!(pictures.windows(2).all(|pair| pair[0] != pair[1]));
}

#[test]
fn the_h265_trial_asks_only_for_filters_the_synology_ffmpeg_has() {
    let built = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../../clients/synology/ffmpeg/configure.args"
    );
    let built = std::fs::read_to_string(built).unwrap();
    let has: Vec<&str> = built
        .lines()
        .filter_map(|line| line.strip_prefix("--enable-filter="))
        .flat_map(|names| names.split(','))
        .collect();

    let missing: Vec<&str> = TRIAL_SOURCE
        .split(',')
        .filter_map(|filter| filter.split('=').next())
        .filter(|name| !has.contains(name))
        .collect();

    assert!(missing.is_empty(), "{missing:?}");
}

#[test]
fn the_h265_trial_goes_to_the_chip_at_the_bitrate_of_a_film() {
    let of = |accel| {
        let cmd = trial(accel);
        let args: Vec<String> = cmd
            .get_args()
            .map(|arg| arg.to_string_lossy().into())
            .collect();
        line(&args)
    };

    let intel = of(VAAPI);
    let nvidia = of(NVENC);

    assert!(
        intel.contains(
            "-frames:v 240 -vf format=nv12,hwupload \
             -c:v hevc_vaapi -compression_level 7 -b:v 1300000"
        ),
        "{intel}"
    );
    assert!(intel.contains("-vaapi_device"), "{intel}");
    assert!(
        nvidia.contains("-frames:v 240 -c:v hevc_nvenc -preset p4 -rc vbr -b:v 1300000"),
        "{nvidia}"
    );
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
