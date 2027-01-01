use serde_json::Value;

use super::*;

fn answering(answer: impl Fn(&str, &Value) -> Option<Value> + Send + Sync + 'static) -> Faces {
    Faces::new(Point::stub(POINT, answer))
}

fn pictures(contents: &[&str]) -> (kroma_testing::TempDir, Vec<std::path::PathBuf>) {
    let dir = kroma_testing::temp_dir("faces");
    let write = |(place, content): (usize, &&str)| {
        let at = dir.path().join(place.to_string());
        std::fs::write(&at, content).unwrap();
        at
    };
    let files = contents.iter().enumerate().map(write).collect();
    (dir, files)
}

#[test]
fn each_picture_is_sent_in_base64_and_gets_its_own_faces() {
    let (_dir, files) = pictures(&["one", "two"]);
    let faces = answering(|method, ask| {
        assert_eq!((method, ask), ("read", &json!({ "pictures": ["b25l", "dHdv"] })));
        Some(json!([[], [{ "width": 0.5, "height": 0.25, "vector": [1.0, 0.5], "sure": 0.9 }]]))
    });

    let read = faces.read(&files).unwrap();

    let face = Face {
        width: 0.5,
        height: 0.25,
        vector: vec![1.0, 0.5],
    };
    assert_eq!(read, [vec![], vec![face]]);
}

#[test]
fn an_answer_for_another_number_of_pictures_is_refused() {
    let (_dir, files) = pictures(&["one", "two"]);
    let faces = answering(|_, _| Some(json!([[]])));

    let refused = faces.read(&files).unwrap_err();

    assert_eq!(refused.to_string(), "faces answered for 1 pictures of 2");
}

#[test]
fn a_picture_that_is_gone_or_a_module_that_fails_says_so() {
    let (_dir, files) = pictures(&["one"]);
    let failing = answering(|_, _| None);
    let nobody = Faces::new(Point::absent(POINT));

    let gone = failing.read(&["/nowhere.jpg"]);
    let failed = failing.read(&files).unwrap_err();
    let absent = nobody.read(&files).unwrap_err();

    assert!(gone.is_err());
    assert!(failed.to_string().contains("read no faces"), "{failed}");
    assert_eq!(absent.to_string(), "no module reads faces");
}

#[test]
fn a_model_with_no_name_or_no_measure_is_none() {
    let model = |meta: Value| answering(move |_, _| Some(meta.clone())).model();

    let known = model(json!({ "model": "sface", "alike": 0.363 }));
    let unnamed = model(json!({ "alike": 0.363 }));
    let unmeasured = model(json!({ "model": "sface" }));

    assert_eq!(known.map(|known| known.name), Some("sface".to_owned()));
    assert_eq!((unnamed, unmeasured), (None, None));
    assert_eq!(Faces::new(Point::absent(POINT)).model(), None);
}
