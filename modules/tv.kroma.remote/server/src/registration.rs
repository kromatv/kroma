use std::collections::BTreeSet;

const REGISTERED: &str = "Registered tunnel connection";
const UNREGISTERED: &str = "Unregistered tunnel connection";
const TERMINATED: &str = "Connection terminated";
const REFUSED: &str = "Register tunnel error from server side";

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Event {
    Registered(u8),
    Dropped(u8),
    Refused { conn: Option<u8>, reason: String },
}

#[derive(Default)]
pub(crate) struct Registration {
    connections: BTreeSet<u8>,
    refusal: Option<String>,
}

impl Registration {
    pub(crate) fn apply(&mut self, event: Event) {
        match event {
            Event::Registered(conn) => {
                self.connections.insert(conn);
                self.refusal = None;
            }
            Event::Dropped(conn) => {
                self.connections.remove(&conn);
            }
            Event::Refused { conn, reason } => {
                self.connections.retain(|up| Some(*up) != conn);
                self.refusal = Some(reason);
            }
        }
    }

    pub(crate) fn connections(&self) -> usize {
        self.connections.len()
    }

    pub(crate) fn refusal(&self) -> Option<String> {
        self.refusal.clone()
    }
}

pub(crate) fn read(line: &str) -> Option<Event> {
    let conn = field(line, "connIndex").and_then(|v| v.parse().ok());
    if line.contains(UNREGISTERED) || line.contains(TERMINATED) {
        return conn.map(Event::Dropped);
    }
    if line.contains(REGISTERED) {
        return conn.map(Event::Registered);
    }
    if line.contains(REFUSED) {
        let reason = field(line, "error").unwrap_or_else(|| REFUSED.to_string());
        return Some(Event::Refused { conn, reason });
    }
    None
}

fn field(line: &str, key: &str) -> Option<String> {
    let needle = format!(" {key}=");
    let value = &line[line.find(&needle)? + needle.len()..];
    match value.strip_prefix('"') {
        Some(quoted) => Some(unquote(quoted)),
        None => Some(
            value
                .split_whitespace()
                .next()
                .unwrap_or_default()
                .to_string(),
        ),
    }
}

fn unquote(quoted: &str) -> String {
    let mut out = String::new();
    let mut chars = quoted.chars();
    while let Some(c) = chars.next() {
        match c {
            '"' => break,
            '\\' => out.extend(chars.next()),
            _ => out.push(c),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const REGISTERED_LINE: &str = "2026-11-30T09:22:51Z INF Registered tunnel connection connIndex=2 connection=8f1b event=0 ip=198.41.200.13 location=zrh01 protocol=quic";
    const REFUSED_LINE: &str = r#"2026-11-30T09:22:52Z ERR Register tunnel error from server side error="Unauthorized: Invalid tunnel secret" connIndex=0 event=0 ip=198.41.192.7"#;

    #[test]
    fn reads_the_connection_cloudflare_registered() {
        let event = read(REGISTERED_LINE);

        assert_eq!(event, Some(Event::Registered(2)));
    }

    #[test]
    fn reads_the_reason_cloudflare_gave_for_refusing_a_connection() {
        let event = read(REFUSED_LINE);

        assert_eq!(
            event,
            Some(Event::Refused {
                conn: Some(0),
                reason: "Unauthorized: Invalid tunnel secret".into()
            })
        );
    }

    #[test]
    fn reads_a_dropped_connection_from_either_way_cloudflared_reports_it() {
        let terminated = r#"2026-11-30T09:30:00Z ERR Connection terminated error="timeout: no recent network activity" connIndex=1"#;
        let unregistered = "2026-11-30T09:30:00Z INF Unregistered tunnel connection connIndex=3 event=0 ip=198.41.200.13";

        let events = (read(terminated), read(unregistered));

        assert_eq!(events, (Some(Event::Dropped(1)), Some(Event::Dropped(3))));
    }

    #[test]
    fn keeps_an_escaped_quote_inside_the_reason() {
        let line = r#"ERR Register tunnel error from server side error="tunnel \"home\" not found" connIndex=0"#;

        let event = read(line);

        assert_eq!(
            event,
            Some(Event::Refused {
                conn: Some(0),
                reason: r#"tunnel "home" not found"#.into()
            })
        );
    }

    #[test]
    fn ignores_lines_that_say_nothing_about_registration() {
        let lines = [
            "2026-11-30T09:22:50Z INF Starting tunnel tunnelID=122335f7",
            "2026-11-30T09:22:52Z INF Retrying connection in up to 2s connIndex=0",
            "hello",
        ];

        let events: Vec<_> = lines.iter().filter_map(|l| read(l)).collect();

        assert!(events.is_empty());
    }

    #[test]
    fn counts_a_connection_as_up_until_it_drops_or_is_refused() {
        let mut registration = Registration::default();
        let refused = |conn| Event::Refused {
            conn,
            reason: "Unauthorized".into(),
        };

        (0..4).for_each(|conn| registration.apply(Event::Registered(conn)));
        registration.apply(Event::Dropped(0));
        registration.apply(refused(Some(1)));
        registration.apply(refused(None));

        assert_eq!(registration.connections(), 2);
    }

    #[test]
    fn forgets_a_refusal_once_cloudflare_registers_a_connection() {
        let mut registration = Registration::default();
        registration.apply(Event::Refused {
            conn: Some(0),
            reason: "Unauthorized".into(),
        });

        let refused = registration.refusal();
        registration.apply(Event::Registered(0));

        assert_eq!(refused.as_deref(), Some("Unauthorized"));
        assert_eq!(registration.refusal(), None);
        assert_eq!(registration.connections(), 1);
    }
}
