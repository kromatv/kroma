use tokio::io::AsyncWriteExt;

use super::*;

#[tokio::test]
async fn a_log_hears_each_line_and_the_last_one_once_the_component_is_gone() {
    let heard = Arc::new(Mutex::new(Vec::new()));
    let lines = Arc::clone(&heard);
    let stream = LineStream::new(Arc::new(move |line: &str| {
        lines.lock().unwrap().push(line.to_string())
    }));
    let mut written = Box::into_pin(stream.async_stream());

    written.write_all(b"first\r\nsec").await.unwrap();
    written.write_all(b"ond\nthi").await.unwrap();
    written.shutdown().await.unwrap();
    let whole = heard.lock().unwrap().clone();
    assert!(!stream.is_terminal());
    drop(stream);

    assert_eq!(whole, ["first", "second"]);
    assert_eq!(*heard.lock().unwrap(), ["first", "second", "thi"]);
}
