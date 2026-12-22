//! What devices on the local network announce over SSDP, heard for a module that
//! asks, so a router that answers no search is still found by its announcements.

use std::collections::HashMap;
use std::io;
use std::net::{IpAddr, Ipv4Addr, SocketAddrV4, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use kroma_wasm_host::Reply;
use socket2::{Domain, Protocol, Socket, Type};

use super::lan::headers_of;

const GROUP: Ipv4Addr = Ipv4Addr::new(239, 255, 255, 250);
const PORT: u16 = 1900;
const MOST_DEVICES: usize = 64;
const DEFAULT_MAX_AGE: Duration = Duration::from_secs(1800);
const POLL: Duration = Duration::from_millis(500);
const EVERY_TARGET: &str = "ssdp:all";

struct Notice {
    target: String,
    reply: Reply,
    until: Instant,
}

#[derive(Default)]
pub(super) struct Notices {
    by_device: Mutex<HashMap<String, Notice>>,
}

fn header<'a>(headers: &'a [(String, String)], name: &str) -> Option<&'a str> {
    headers
        .iter()
        .find(|(key, _)| key == name)
        .map(|(_, value)| value.as_str())
}

fn max_age(headers: &[(String, String)]) -> Duration {
    header(headers, "cache-control")
        .and_then(|value| {
            value
                .split(',')
                .find_map(|part| part.trim().strip_prefix("max-age="))
        })
        .and_then(|seconds| seconds.trim().parse().ok())
        .map_or(DEFAULT_MAX_AGE, Duration::from_secs)
}

enum Heard {
    Alive(String, Notice),
    Gone(String),
}

fn notice_of(from: IpAddr, datagram: &str) -> Option<Heard> {
    if !datagram.starts_with("NOTIFY ") {
        return None;
    }
    let headers = headers_of(datagram);
    let device = header(&headers, "usn")?.to_string();
    let target = header(&headers, "nt")?.to_string();
    if header(&headers, "nts") == Some("ssdp:byebye") {
        return Some(Heard::Gone(device));
    }
    let until = Instant::now() + max_age(&headers);
    let reply = Reply {
        source: from.to_string(),
        headers,
    };
    Some(Heard::Alive(
        device,
        Notice {
            target,
            reply,
            until,
        },
    ))
}

impl Notices {
    pub(super) fn hear(&self, from: IpAddr, datagram: &str) {
        let Some(heard) = notice_of(from, datagram) else {
            return;
        };
        let mut by_device = self
            .by_device
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        match heard {
            Heard::Gone(device) => {
                by_device.remove(&device);
            }
            Heard::Alive(device, notice) => {
                if !by_device.contains_key(&device) && by_device.len() >= MOST_DEVICES {
                    forget_the_oldest(&mut by_device);
                }
                by_device.insert(device, notice);
            }
        }
    }

    pub(super) fn heard(&self, target: &str) -> Vec<Reply> {
        let now = Instant::now();
        let mut heard = self
            .by_device
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        heard.retain(|_, notice| notice.until > now);
        heard
            .values()
            .filter(|notice| target == EVERY_TARGET || notice.target == target)
            .map(|notice| notice.reply.clone())
            .collect()
    }
}

fn forget_the_oldest(heard: &mut HashMap<String, Notice>) {
    let oldest = heard
        .iter()
        .min_by_key(|(_, notice)| notice.until)
        .map(|(device, _)| device.clone());
    if let Some(device) = oldest {
        heard.remove(&device);
    }
}

pub(super) fn group_socket(interface: Ipv4Addr) -> io::Result<UdpSocket> {
    let socket = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
    socket.set_reuse_address(true)?;
    socket.bind(&SocketAddrV4::new(Ipv4Addr::UNSPECIFIED, PORT).into())?;
    socket.join_multicast_v4(&GROUP, &interface)?;
    Ok(socket.into())
}

pub(super) struct Hearing {
    notices: Arc<Notices>,
    stop: Arc<AtomicBool>,
}

impl Hearing {
    pub(super) fn on(socket: UdpSocket) -> io::Result<Self> {
        socket.set_read_timeout(Some(POLL))?;
        let notices = Arc::new(Notices::default());
        let stop = Arc::new(AtomicBool::new(false));
        let (heard, stopped) = (notices.clone(), stop.clone());
        std::thread::Builder::new()
            .name("ssdp-notices".into())
            .spawn(move || listen(&socket, &heard, &stopped))?;
        Ok(Self { notices, stop })
    }

    pub(super) fn heard(&self, target: &str) -> Vec<Reply> {
        self.notices.heard(target)
    }
}

impl Drop for Hearing {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

fn listen(socket: &UdpSocket, notices: &Notices, stop: &AtomicBool) {
    let mut buffer = [0_u8; 2048];
    while !stop.load(Ordering::Relaxed) {
        if let Ok((read, from)) = socket.recv_from(&mut buffer) {
            notices.hear(from.ip(), &String::from_utf8_lossy(&buffer[..read]));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ROUTER: &str = "192.168.1.1";

    fn alive(device: &str, target: &str, max_age: u32) -> String {
        format!(
            "NOTIFY * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nCACHE-CONTROL: max-age={max_age}\r\n\
LOCATION: http://192.168.1.1:60000/9b31d406/gatedesc.xml\r\nNT: {target}\r\nNTS: ssdp:alive\r\n\
SERVER: Unspecified, UPnP/1.0, SoftAtHome\r\nUSN: {device}::{target}\r\n\r\n"
        )
    }

    fn byebye(device: &str, target: &str) -> String {
        format!(
            "NOTIFY * HTTP/1.1\r\nNT: {target}\r\nNTS: ssdp:byebye\r\nUSN: {device}::{target}\r\n\r\n"
        )
    }

    fn from(address: &str) -> IpAddr {
        address.parse().unwrap()
    }

    const IGD: &str = "urn:schemas-upnp-org:device:InternetGatewayDevice:2";

    #[test]
    fn a_notice_is_heard_by_its_target_from_the_address_it_came_from() {
        let notices = Notices::default();

        notices.hear(from(ROUTER), &alive("uuid:box", IGD, 1800));

        let heard = notices.heard(IGD);
        assert_eq!(heard.len(), 1);
        assert_eq!(heard[0].source, ROUTER);
        let location = header(&heard[0].headers, "location");
        assert_eq!(
            location,
            Some("http://192.168.1.1:60000/9b31d406/gatedesc.xml")
        );
    }

    #[test]
    fn a_notice_of_another_target_is_left_out_unless_every_target_is_asked() {
        let notices = Notices::default();

        notices.hear(from(ROUTER), &alive("uuid:box", "upnp:rootdevice", 1800));

        assert!(notices.heard(IGD).is_empty());
        assert_eq!(notices.heard("ssdp:all").len(), 1);
    }

    #[test]
    fn a_device_that_says_goodbye_is_forgotten() {
        let notices = Notices::default();
        notices.hear(from(ROUTER), &alive("uuid:box", IGD, 1800));

        notices.hear(from(ROUTER), &byebye("uuid:box", IGD));

        assert!(notices.heard(IGD).is_empty());
    }

    #[test]
    fn a_notice_past_its_max_age_is_forgotten() {
        let notices = Notices::default();

        notices.hear(from(ROUTER), &alive("uuid:box", IGD, 0));

        assert!(notices.heard(IGD).is_empty());
    }

    #[test]
    fn a_notice_without_a_max_age_is_kept_half_an_hour() {
        let headers = headers_of("NOTIFY * HTTP/1.1\r\nNT: x\r\n\r\n");

        assert_eq!(max_age(&headers), Duration::from_secs(1800));
    }

    #[test]
    fn an_answer_to_a_search_or_a_search_is_not_a_notice() {
        let notices = Notices::default();
        let answer = alive("uuid:box", IGD, 1800).replace("NOTIFY * HTTP/1.1", "HTTP/1.1 200 OK");
        let search = alive("uuid:box", IGD, 1800).replace("NOTIFY", "M-SEARCH");

        notices.hear(from(ROUTER), &answer);
        notices.hear(from(ROUTER), &search);
        notices.hear(from(ROUTER), "NOTIFY * HTTP/1.1\r\nNT: x\r\n\r\n");

        assert!(notices.heard("ssdp:all").is_empty());
    }

    #[test]
    fn a_crowded_network_forgets_the_notice_that_expires_first() {
        let notices = Notices::default();
        notices.hear(from(ROUTER), &alive("uuid:first", IGD, 10));

        for device in 0..MOST_DEVICES {
            notices.hear(from(ROUTER), &alive(&format!("uuid:{device}"), IGD, 1800));
        }

        let heard = notices.heard(IGD);
        assert_eq!(heard.len(), MOST_DEVICES);
        assert!(heard.iter().all(|reply| {
            !header(&reply.headers, "usn").is_some_and(|usn| usn.starts_with("uuid:first:"))
        }));
    }

    #[test]
    fn the_group_is_heard_beside_another_program_that_listens_to_it() {
        let other = group_socket(Ipv4Addr::LOCALHOST).unwrap();

        let ours = group_socket(Ipv4Addr::LOCALHOST).unwrap();

        assert_eq!(ours.local_addr().unwrap(), other.local_addr().unwrap());
    }

    #[test]
    #[expect(
        clippy::disallowed_methods,
        reason = "the test plays the router, sending its notice to the socket under test"
    )]
    fn a_hearing_records_what_reaches_its_socket_until_it_is_dropped() {
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        let address = socket.local_addr().unwrap();
        let hearing = Hearing::on(socket).unwrap();
        let router = UdpSocket::bind("127.0.0.1:0").unwrap();

        router
            .send_to(alive("uuid:box", IGD, 1800).as_bytes(), address)
            .unwrap();

        let deadline = Instant::now() + Duration::from_secs(5);
        while hearing.heard(IGD).is_empty() && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(10));
        }
        assert_eq!(hearing.heard(IGD)[0].source, "127.0.0.1");
        let stop = hearing.stop.clone();
        drop(hearing);
        assert!(stop.load(Ordering::Relaxed));
    }
}
