use std::io::Write;
use std::path::{Path, PathBuf};

use anyhow::{Result, anyhow, bail};
use kroma_module_sdk::host::process::Command;

pub struct Request {
    url: String,
    socket: Option<String>,
    authorization: String,
    body: Option<String>,
}

impl Request {
    pub(crate) fn peer(url: &str, token: &str, body: &str) -> Result<Self> {
        let (socket, path) = url
            .strip_prefix("http+unix://")
            .and_then(|endpoint| endpoint.split_once('/'))
            .ok_or_else(|| anyhow!("download engine has no Unix endpoint"))?;
        let (socket, _) = form_urlencoded::parse(socket.as_bytes())
            .next()
            .ok_or_else(|| anyhow!("download engine has no Unix socket"))?;
        Ok(Self {
            url: format!("http://localhost/{path}"),
            socket: Some(socket.into_owned()),
            authorization: format!("Bearer {token}"),
            body: Some(body.to_string()),
        })
    }

    pub(crate) fn helper(url: String, authorization: String) -> Self {
        Self {
            url,
            authorization,
            socket: None,
            body: None,
        }
    }

    pub(crate) async fn send(&self, private_dir: &Path) -> Result<()> {
        let config = self.config()?;
        let path = private_dir.join("cleanup.curl");
        match std::fs::remove_file(&path) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(error.into()),
        }
        let mut file = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)?;
        let config_file = ConfigFile(path);
        file.write_all(config.as_bytes())?;
        drop(file);

        // A component can wait cooperatively for a program, while a host HTTP call blocks its only thread.
        let child = Command::new("curl")
            .args(["-q", "--config", &config_file.0.to_string_lossy()])
            .spawn()
            .map_err(anyhow::Error::msg)?;
        if child.wait().await.map_err(anyhow::Error::msg)? != 0 {
            bail!("the download engine's cleanup request failed");
        }
        if self.socket.is_some() {
            let reply: Result<(), String> = serde_json::from_slice(&child.read_stdout(4096))?;
            reply.map_err(anyhow::Error::msg)?;
        }
        Ok(())
    }

    fn config(&self) -> Result<String> {
        let mut out = "silent\nfail\ngloboff\nnoproxy = \"*\"\nproto = \"=http\"\nmax-time = 120\nrequest = POST\n".to_string();
        option(&mut out, "url", &self.url)?;
        option(&mut out, "header", &format!("Authorization: {}", self.authorization))?;
        if let Some(socket) = &self.socket {
            option(&mut out, "unix-socket", socket)?;
        }
        if let Some(body) = &self.body {
            option(&mut out, "header", "Content-Type: application/json")?;
            option(&mut out, "data-raw", body)?;
        } else {
            option(&mut out, "header", "Content-Type: text/plain")?;
        }
        Ok(out)
    }
}

fn option(out: &mut String, name: &str, value: &str) -> Result<()> {
    use std::fmt::Write as _;
    if value.chars().any(char::is_control) {
        bail!("invalid download cleanup request value");
    }
    let quoted = value.replace('\\', "\\\\").replace('"', "\\\"");
    writeln!(out, "{name} = \"{quoted}\"")?;
    Ok(())
}

struct ConfigFile(PathBuf);

impl Drop for ConfigFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(all(unix, not(target_family = "wasm")))]
    #[tokio::test]
    async fn the_worker_posts_the_cleanup_to_the_peer_socket() {
        use std::io::{BufRead, BufReader, Read};
        use std::os::unix::net::UnixListener;

        let dir = kroma_module_sdk::testing::temp_dir("cleanup-peer");
        let socket = dir.path().join("host.sock");
        let listener = UnixListener::bind(&socket).unwrap();
        let server = std::thread::spawn(move || {
            let (stream, _) = listener.accept().unwrap();
            let mut stream = BufReader::new(stream);
            let mut headers = String::new();
            loop {
                let mut line = String::new();
                assert!(stream.read_line(&mut line).unwrap() > 0);
                if line == "\r\n" {
                    break;
                }
                headers.push_str(&line);
            }
            assert!(headers.starts_with("POST /api/module/peer/_port/remove HTTP/"));
            assert!(headers.contains("Authorization: Bearer port-token"));
            let mut body = [0; 20];
            stream.read_exact(&mut body).unwrap();
            assert_eq!(&body, br#"{"delete_data":true}"#);
            stream.get_mut().write_all(
                b"HTTP/1.1 200 OK\r\nContent-Length: 11\r\nConnection: close\r\n\r\n{\"Ok\":null}",
            ).unwrap();
        });
        let socket = crate::torrent_file::encode(&socket.to_string_lossy());
        let endpoint = format!("http+unix://{socket}/api/module/peer/_port/remove");
        let request = Request::peer(&endpoint, "port-token", r#"{"delete_data":true}"#).unwrap();

        request.send(dir.path()).await.unwrap();
        server.join().unwrap();
        assert!(!dir.path().join("cleanup.curl").exists());
    }

    #[test]
    fn the_rqbit_request_posts_an_empty_plain_text_body() {
        let config = Request::helper("http://127.0.0.1:3000/torrents/hash/delete".into(), "Basic token".into())
            .config()
            .unwrap();
        assert!(config.contains("header = \"Authorization: Basic token\""));
        assert!(config.contains("header = \"Content-Type: text/plain\""));
    }

    #[test]
    fn the_peer_request_keeps_its_unix_socket_and_json_body() {
        let request = Request::peer(
            "http+unix://%2Fdata%2Ftest%20path%2Fhost.sock/api/module/peer/_port/remove",
            "port-token",
            r#"{"args":{"delete_data":true}}"#,
        )
        .unwrap();

        let config = request.config().unwrap();
        assert!(config.contains("unix-socket = \"/data/test path/host.sock\""));
        assert!(config.contains("url = \"http://localhost/api/module/peer/_port/remove\""));
        assert!(config.contains(r#"data-raw = "{\"args\":{\"delete_data\":true}}""#));
    }
}
