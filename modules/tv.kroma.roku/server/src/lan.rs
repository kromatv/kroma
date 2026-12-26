//! Where a Roku on the LAN reaches this server: the core's port, on the
//! address the routing table would use to leave the box.

use std::net::{IpAddr, SocketAddr};

use kroma::host::lan;

pub fn server_url() -> Option<String> {
    on_the_lan(port_in(&core_port()?)?, &lan::addresses())
}

pub fn core_port() -> Option<String> {
    std::env::var("KROMA_CORE_PORT").ok()
}

pub fn port_in(named: &str) -> Option<u16> {
    named.trim().parse().ok()
}

fn on_the_lan(port: u16, addresses: &[String]) -> Option<String> {
    let ip: IpAddr = addresses.first()?.parse().ok()?;
    Some(format!("http://{}", SocketAddr::new(ip, port)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_port_is_the_one_the_server_names_and_never_a_guess() {
        assert_eq!(port_in("4040"), Some(4040));
        assert_eq!(port_in("http://kroma.local"), None);
        assert_eq!(port_in(""), None);
    }

    #[test]
    fn a_roku_is_handed_the_first_address_and_no_url_without_one() {
        let addresses = ["192.168.1.20".to_string(), "10.0.0.2".to_string()];

        assert_eq!(
            on_the_lan(4040, &addresses).as_deref(),
            Some("http://192.168.1.20:4040")
        );
        assert_eq!(
            on_the_lan(4040, &["fd00::20".to_string()]).as_deref(),
            Some("http://[fd00::20]:4040")
        );
        assert_eq!(on_the_lan(4040, &[]), None);
        assert_eq!(on_the_lan(4040, &["kroma.local".to_string()]), None);
    }
}
