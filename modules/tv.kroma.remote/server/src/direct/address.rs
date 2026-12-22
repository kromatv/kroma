//! The plain `http://` addresses a router hands out for its description and
//! its control point, and which of them stay on the router that announced them.

pub(crate) fn origin_of(url: &str) -> Option<&str> {
    let rest = url.strip_prefix("http://")?;
    let authority = rest.split(['/', '?', '#']).next().unwrap_or(rest);
    (!authority.is_empty()).then(|| &url[.."http://".len() + authority.len()])
}

pub(crate) fn host_of(url: &str) -> Option<&str> {
    let authority = origin_of(url)?.strip_prefix("http://")?;
    let host = authority
        .rsplit_once(':')
        .map_or(authority, |(host, _)| host);
    (!host.is_empty()).then_some(host)
}

pub(crate) fn resolve(base: &str, path: &str) -> Option<String> {
    let path = path.trim();
    if path.starts_with("http://") {
        return (host_of(path)? == host_of(base)?).then(|| path.to_string());
    }
    let origin = origin_of(base)?;
    let path = path.trim_start_matches('/');
    Some(format!("{origin}/{path}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    const LOCATION: &str = "http://192.168.1.1:60000/9b31d406/gatedesc.xml";

    #[test]
    fn the_origin_and_host_leave_out_the_port_and_the_path_as_asked() {
        assert_eq!(origin_of(LOCATION), Some("http://192.168.1.1:60000"));
        assert_eq!(host_of(LOCATION), Some("192.168.1.1"));
        assert_eq!(host_of("http://10.0.0.1"), Some("10.0.0.1"));
    }

    #[test]
    fn an_address_that_is_not_plain_http_has_no_host() {
        assert_eq!(host_of("https://192.168.1.1/desc.xml"), None);
        assert_eq!(host_of("http:///desc.xml"), None);
        assert_eq!(origin_of("192.168.1.1/desc.xml"), None);
    }

    #[test]
    fn a_path_resolves_on_the_router_that_described_it() {
        let control = "/9b31d406/upnp/control/WANIPConn1";

        assert_eq!(
            resolve(LOCATION, control).as_deref(),
            Some("http://192.168.1.1:60000/9b31d406/upnp/control/WANIPConn1")
        );
        assert_eq!(
            resolve(LOCATION, "ctl/IPConn").as_deref(),
            Some("http://192.168.1.1:60000/ctl/IPConn")
        );
    }

    #[test]
    fn a_full_address_is_kept_only_on_the_same_host() {
        let same = "http://192.168.1.1:5000/ctl/IPConn";

        assert_eq!(resolve(LOCATION, same).as_deref(), Some(same));
        assert_eq!(resolve(LOCATION, "http://203.0.113.7/ctl/IPConn"), None);
    }
}
