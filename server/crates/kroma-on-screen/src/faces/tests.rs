use super::*;

const ALIKE: f32 = 0.40;

fn vector(actor: usize, own: f32, shade: usize) -> Vec<f32> {
    let mut vector = vec![0.0; 64];
    vector[actor] = own;
    vector[32 + shade] = (1.0 - own * own).sqrt();
    vector
}

fn portraits(actors: usize) -> Vec<Vec<Vec<f32>>> {
    (0..actors).map(|actor| vec![vector(actor, 1.0, 0)]).collect()
}

fn face(picture: usize, vector: Vec<f32>) -> Face {
    Face { picture, vector }
}

#[test]
fn a_face_near_a_portrait_is_that_actor() {
    let faces = [face(0, vector(1, 0.7, 1)), face(1, vector(0, 0.7, 2))];

    let named = named(&portraits(2), &faces, ALIKE);

    assert_eq!(named, vec![Some(1), Some(0)]);
}

#[test]
fn a_face_near_nobody_has_no_name() {
    let faces = [face(0, vector(5, 1.0, 1)), face(1, vector(0, 0.39, 2))];

    let named = named(&portraits(2), &faces, ALIKE);

    assert_eq!(named, vec![None, None]);
}

#[test]
fn a_face_as_near_to_two_actors_has_no_name() {
    let mut between = vec![0.0; 64];
    between[0] = 0.72;
    between[1] = 0.69;

    let named = named(&portraits(2), &[face(0, between)], ALIKE);

    assert_eq!(named, vec![None]);
}

#[test]
fn an_actor_seen_often_is_known_by_how_they_look_in_the_film() {
    let in_the_film = |own| vector(0, own, 7);
    let sure = (0..4).map(|picture| face(picture, in_the_film(0.6)));
    let turned_away = face(9, in_the_film(0.2));
    let faces: Vec<Face> = sure.chain([turned_away]).collect();

    let seen_often = named(&portraits(2), &faces, ALIKE);
    let seen_twice = named(&portraits(2), &faces[2..], ALIKE);

    assert_eq!(seen_often, vec![Some(0); 5]);
    assert_eq!(seen_twice, vec![Some(0), Some(0), None]);
}

#[test]
fn nobody_is_in_a_picture_twice() {
    let faces = [
        face(3, vector(0, 0.6, 1)),
        face(3, vector(0, 0.9, 2)),
        face(4, vector(0, 0.6, 3)),
    ];

    let named = named(&portraits(1), &faces, ALIKE);

    assert_eq!(named, vec![None, Some(0), Some(0)]);
}

#[test]
fn a_twin_face_in_one_picture_is_named_once() {
    let faces = [face(3, vector(0, 0.9, 1)), face(3, vector(0, 0.9, 1))];

    let named = named(&portraits(1), &faces, ALIKE);

    assert_eq!(named.iter().flatten().count(), 1);
}

#[test]
fn an_actor_seen_once_has_to_be_nearer() {
    let doubtful = [face(0, vector(0, 0.45, 1))];
    let sure = [face(0, vector(0, 0.55, 1))];

    assert_eq!(named(&portraits(1), &doubtful, ALIKE), vec![None]);
    assert_eq!(named(&portraits(1), &sure, ALIKE), vec![Some(0)]);
}

#[test]
fn several_portraits_count_by_their_three_nearest() {
    let mut actor = vec![vec![vector(0, 0.8, 1), vector(0, 0.8, 2), vector(0, 0.8, 3)]];
    actor[0].extend([vector(9, 1.0, 4), vector(9, 1.0, 5)]);

    let named = named(&actor, &[face(0, vector(0, 0.9, 6))], ALIKE);

    assert_eq!(named, vec![Some(0)]);
}

#[test]
fn an_actor_with_no_portrait_and_a_vector_of_nothing_name_nobody() {
    let no_portrait = [Vec::new(), vec![vector(1, 1.0, 0)]];

    let named = named(&no_portrait, &[face(0, vec![0.0; 64]), face(1, vector(1, 0.9, 2))], ALIKE);

    assert_eq!(named, vec![None, Some(1)]);
}
