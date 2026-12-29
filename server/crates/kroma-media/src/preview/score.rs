use std::iter::Sum;

const MIDDLE_GREY: f32 = 105.0;
const MUCH_CONTRAST: f32 = 60.0;
const MUCH_COLOUR: f32 = 60.0;
const MUCH_DETAIL: f32 = 16.0;

/// One picture as rows of red, green and blue.
pub(super) type Picture = Vec<Vec<[f32; 3]>>;

/// How much a picture has to show, from 0 for a black, white or empty one to 3:
/// well lit, contrasted, coloured and detailed.
pub(super) fn score(picture: &Picture) -> f32 {
    let light: Vec<Vec<f32>> = picture
        .iter()
        .map(|row| row.iter().map(luma).collect())
        .collect();
    let lit = 1.0 - (mean(light.iter().flatten().copied()) - MIDDLE_GREY).abs() / MIDDLE_GREY;
    let contrast = spread(light.iter().flatten().copied());
    lit.max(0.0)
        * (share(contrast, MUCH_CONTRAST)
            + share(colour(picture), MUCH_COLOUR)
            + share(detail(&light), MUCH_DETAIL))
}

fn luma([red, green, blue]: &[f32; 3]) -> f32 {
    0.299 * red + 0.587 * green + 0.114 * blue
}

fn colour(picture: &Picture) -> f32 {
    let pixels = || picture.iter().flatten();
    let red_green = pixels().map(|[red, green, _]| red - green);
    let yellow_blue = pixels().map(|[red, green, blue]| (red + green) / 2.0 - blue);
    let varied = spread(red_green.clone()).hypot(spread(yellow_blue.clone()));
    varied + 0.3 * mean(red_green).hypot(mean(yellow_blue))
}

fn detail(light: &[Vec<f32>]) -> f32 {
    let across = light
        .iter()
        .flat_map(|row| row.windows(2).map(|pair| (pair[0] - pair[1]).abs()));
    let down = light.windows(2).flat_map(|rows| {
        let pairs = rows[0].iter().zip(&rows[1]);
        pairs.map(|(above, below)| (above - below).abs())
    });
    mean(across) + mean(down)
}

fn share(value: f32, much: f32) -> f32 {
    value.min(much) / much
}

fn spread(values: impl Iterator<Item = f32> + Clone) -> f32 {
    let middle = mean(values.clone());
    mean(values.map(|value| (value - middle).powi(2))).sqrt()
}

pub(super) fn mean(values: impl Iterator<Item = f32>) -> f32 {
    let Total { sum, count } = values.sum();
    if count == 0 {
        return 0.0;
    }
    (sum / f64::from(count)) as f32
}

struct Total {
    sum: f64,
    count: u32,
}

impl Sum<f32> for Total {
    fn sum<I: Iterator<Item = f32>>(values: I) -> Self {
        let nothing = Self { sum: 0.0, count: 0 };
        values.fold(nothing, |total, value| Self {
            sum: total.sum + f64::from(value),
            count: total.count + 1,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn picture(pixel: impl Fn(usize, usize) -> [f32; 3]) -> Picture {
        (0..18)
            .map(|y| (0..32).map(|x| pixel(x, y)).collect())
            .collect()
    }

    fn checks(dark: [f32; 3], light: [f32; 3]) -> Picture {
        picture(|x, y| {
            if (x / 4 + y / 4) % 2 == 0 {
                dark
            } else {
                light
            }
        })
    }

    #[test]
    fn a_picture_with_nothing_in_it_is_worth_nothing() {
        let empty = [[0.0; 3], [255.0; 3], [105.0; 3]].map(|flat| score(&picture(|_, _| flat)));

        assert_eq!(empty, [0.0; 3]);
    }

    #[test]
    fn a_coloured_scene_is_worth_more_than_the_same_one_in_grey() {
        let grey = score(&checks([40.0; 3], [170.0; 3]));
        let coloured = score(&checks([10.0, 50.0, 90.0], [230.0, 160.0, 60.0]));

        assert!(coloured > grey, "{coloured} against {grey}");
    }

    #[test]
    fn a_dark_scene_is_worth_less_than_the_same_one_well_lit() {
        let lit = score(&checks([40.0; 3], [170.0; 3]));
        let dark = score(&checks([0.0; 3], [50.0; 3]));

        assert!(dark < lit, "{dark} against {lit}");
    }

    #[test]
    fn a_detailed_scene_is_worth_more_than_a_plain_one_of_the_same_two_greys() {
        let plain = picture(|x, _| if x < 16 { [40.0; 3] } else { [170.0; 3] });

        assert!(score(&checks([40.0; 3], [170.0; 3])) > score(&plain));
    }

    #[test]
    fn no_picture_is_worth_more_than_three() {
        let loud = picture(|x, y| match (x + y) % 2 {
            0 => [255.0, 60.0, 0.0],
            _ => [0.0, 120.0, 255.0],
        });

        let worth = score(&loud);

        assert!((1.9..=3.0).contains(&worth), "{worth}");
    }

    #[test]
    fn the_mean_of_nothing_is_nothing() {
        assert_eq!(mean(std::iter::empty()), 0.0);
        assert_eq!(mean([1.0, 2.0, 6.0].into_iter()), 3.0);
    }
}
