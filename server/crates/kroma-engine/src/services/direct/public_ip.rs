use std::net::Ipv4Addr;
use std::sync::Arc;

const FRESH_MS: i64 = 10 * 60_000;
const RETRY_MS: i64 = 60_000;
const MAX_TIME_SECS: u32 = 3;
const MAX_BYTES: u64 = 256;

struct Lookup {
    ip: Option<Ipv4Addr>,
    at_ms: i64,
}

/// This server's public IPv4 as an echo service sees it, asked at most every ten
/// minutes, and every minute while the answer is unknown.
pub struct PublicIp(Arc<Echo>);

struct Echo {
    url: Option<String>,
    last: tokio::sync::Mutex<Option<Lookup>>,
    learned: std::sync::Mutex<Option<Ipv4Addr>>,
}

impl PublicIp {
    pub fn new(url: Option<String>) -> Self {
        Self(Arc::new(Echo {
            url,
            last: tokio::sync::Mutex::new(None),
            learned: std::sync::Mutex::new(None),
        }))
    }

    /// The address the echo last gave, however long ago, without asking again
    /// or waiting for an answer on its way. A house keeps its address for
    /// days, and a caller placing two devices by it cannot hold a list up for
    /// a lookup.
    pub fn learned(&self) -> Option<Ipv4Addr> {
        *self
            .0
            .learned
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// The address last learned, at once, with the echo asked again behind
    /// the caller once it is ten minutes old. Only a server that never learned
    /// its address waits for the echo.
    pub async fn known(&self, now_ms: i64) -> Option<Ipv4Addr> {
        let Some(ip) = self.learned() else {
            return self.get(now_ms).await;
        };
        let echo = Arc::clone(&self.0);
        tokio::spawn(async move { echo.get(now_ms).await });
        Some(ip)
    }

    /// `None` when no echo is configured or it did not answer: an unknown
    /// address places nobody, and nothing waits on it for more than a few
    /// seconds. Callers arriving during a lookup share its answer.
    pub async fn get(&self, now_ms: i64) -> Option<Ipv4Addr> {
        self.0.get(now_ms).await
    }
}

impl Echo {
    async fn get(&self, now_ms: i64) -> Option<Ipv4Addr> {
        let url = self.url.clone()?;
        let mut last = self.last.lock().await;
        if let Some(lookup) = last.as_ref() {
            let fresh_for = if lookup.ip.is_some() {
                FRESH_MS
            } else {
                RETRY_MS
            };
            if now_ms - lookup.at_ms < fresh_for {
                return lookup.ip;
            }
        }
        let ip = tokio::task::spawn_blocking(move || ask(&url))
            .await
            .ok()
            .flatten();
        *last = Some(Lookup { ip, at_ms: now_ms });
        if ip.is_some() {
            *self
                .learned
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner) = ip;
        }
        ip
    }
}

fn ask(url: &str) -> Option<Ipv4Addr> {
    let res = kroma_http::Fetch::new()
        .purpose(super::PURPOSE)
        .max_time(MAX_TIME_SECS)
        .max_bytes(MAX_BYTES)
        .get(url)
        .ok()?;
    if !(200..300).contains(&res.status) {
        return None;
    }
    res.text().trim().parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    type Seen = std::sync::Arc<std::sync::Mutex<Vec<String>>>;

    fn echo(answer: &'static str) -> (String, Seen) {
        crate::test_support::serve_bytes(move |_| (200, answer.as_bytes().to_vec()))
    }

    #[tokio::test]
    async fn the_address_is_asked_once_and_held_for_ten_minutes() {
        let (url, seen) = echo("203.0.113.7\n");
        let public_ip = PublicIp::new(Some(url));

        let first = public_ip.get(0).await;
        let held = public_ip.get(FRESH_MS - 1).await;
        public_ip.get(FRESH_MS).await;

        assert_eq!(first, Some("203.0.113.7".parse().unwrap()));
        assert_eq!(held, first);
        assert_eq!(seen.lock().unwrap().len(), 2);
    }

    #[tokio::test]
    async fn an_answer_that_is_not_an_address_is_unknown_and_asked_again_a_minute_later() {
        let (url, seen) = echo("<html>blocked</html>");
        let public_ip = PublicIp::new(Some(url));

        let first = public_ip.get(0).await;
        public_ip.get(RETRY_MS - 1).await;
        public_ip.get(RETRY_MS).await;

        assert_eq!(first, None);
        assert_eq!(seen.lock().unwrap().len(), 2);
    }

    #[tokio::test]
    async fn a_learned_address_is_answered_at_once_and_asked_again_behind_the_caller() {
        let asked = std::sync::atomic::AtomicUsize::new(0);
        let (url, _) = crate::test_support::serve_bytes(move |_| {
            let n = asked.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            (
                200,
                ["203.0.113.7", "203.0.113.8"][n.min(1)].as_bytes().to_vec(),
            )
        });
        let public_ip = PublicIp::new(Some(url));
        let moved: Ipv4Addr = "203.0.113.8".parse().unwrap();

        public_ip.get(0).await;
        let known = public_ip.known(FRESH_MS).await;
        let asked_again = tokio::time::timeout(std::time::Duration::from_secs(5), async {
            while public_ip.learned() != Some(moved) {
                tokio::time::sleep(std::time::Duration::from_millis(5)).await;
            }
        });
        asked_again.await.unwrap();

        assert_eq!(known, Some("203.0.113.7".parse().unwrap()));
    }

    #[tokio::test]
    async fn a_server_that_never_learned_its_address_waits_for_the_echo() {
        let (url, seen) = echo("203.0.113.7\n");
        let public_ip = PublicIp::new(Some(url));

        let known = public_ip.known(0).await;

        assert_eq!(known, Some("203.0.113.7".parse().unwrap()));
        assert_eq!(seen.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn no_echo_means_no_address_and_no_request() {
        assert_eq!(PublicIp::new(None).get(0).await, None);
    }

    #[tokio::test]
    async fn an_echo_that_cannot_be_reached_is_unknown() {
        let public_ip = PublicIp::new(Some("http://127.0.0.1:1".to_string()));

        assert_eq!(public_ip.get(0).await, None);
    }
}
