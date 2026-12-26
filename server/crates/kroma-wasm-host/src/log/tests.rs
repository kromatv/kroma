use tokio::io::AsyncWriteExt;

use super::*;

#[tokio::test]
async fn a_log_hears_each_whole_line_and_is_no_terminal() {
    let heard = Arc::new(Mutex::new(Vec::new()));
    let lines = Arc::clone(&heard);
    let stream = LineStream::new(Arc::new(move |line: &str| {
        lines.lock().unwrap().push(line.to_string())
    }));
    let mut written = Box::into_pin(stream.async_stream());

    written.write_all(b"first\r\nsec").await.unwrap();
    written.write_all(b"ond\nthi").await.unwrap();
    written.shutdown().await.unwrap();

    assert_eq!(*heard.lock().unwrap(), ["first", "second"]);
    assert!(!stream.is_terminal());
}
