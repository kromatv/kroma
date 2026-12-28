use kroma::testing::FakeUpstream;

use super::*;
use crate::direct::soap::PORT_TAKEN;

const LOCATION: &str = "http://192.168.1.1:60000/9b31d406/gatedesc.xml";

fn service(kind: &str, control: &str) -> String {
    format!(
        "<service><serviceType>urn:schemas-upnp-org:service:{kind}</serviceType>\
<serviceId>urn:upnp-org:serviceId:x</serviceId><controlURL>{control}</controlURL>\
<eventSubURL>/evt</eventSubURL><SCPDURL>/scpd.xml</SCPDURL></service>"
    )
}

fn description(services: &str) -> String {
    format!(
        "<?xml version=\"1.0\"?><root xmlns=\"urn:schemas-upnp-org:device-1-0\">\
<device><deviceType>urn:schemas-upnp-org:device:InternetGatewayDevice:2</deviceType>\
<modelName>http://www.swisscom.ch/internetbox</modelName><deviceList><device>\
<deviceType>urn:schemas-upnp-org:device:WANDevice:2</deviceType><deviceList><device>\
<deviceType>urn:schemas-upnp-org:device:WANConnectionDevice:2</deviceType>\
<serviceList>{services}</serviceList></device></deviceList></device></deviceList></device></root>"
    )
}

fn soap(body: &str) -> String {
    format!("<s:Envelope><s:Body>{body}</s:Body></s:Envelope>")
}

#[test]
fn a_router_description_names_its_ip_connection_on_the_router_itself() {
    let xml = description(&service(
        "WANIPConnection:2",
        "/9b31d406/upnp/control/WANIPConn1",
    ));

    let router = read_description(LOCATION, &xml).unwrap();

    assert_eq!(
        router.control,
        "http://192.168.1.1:60000/9b31d406/upnp/control/WANIPConn1"
    );
    assert_eq!(
        router.service,
        "urn:schemas-upnp-org:service:WANIPConnection:2"
    );
}

#[test]
fn an_ip_connection_is_preferred_to_a_ppp_one_and_the_base_address_is_followed() {
    let services = format!(
        "{}{}",
        service("WANPPPConnection:1", "/ppp"),
        service("WANIPConnection:1", "ip")
    );
    let xml = description(&services).replacen(
        "<device>",
        "<URLBase>http://192.168.1.1:5000/</URLBase><device>",
        1,
    );

    let router = read_description(LOCATION, &xml).unwrap();

    assert_eq!(router.control, "http://192.168.1.1:5000/ip");
    assert_eq!(
        router.service,
        "urn:schemas-upnp-org:service:WANIPConnection:1"
    );
}

#[test]
fn a_description_that_sends_its_calls_to_another_host_offers_nothing() {
    let elsewhere = description(&service("WANIPConnection:2", "http://203.0.113.7/ctl"));
    let based_elsewhere = description(&service("WANIPConnection:2", "/ctl")).replacen(
        "<device>",
        "<URLBase>http://203.0.113.7/</URLBase><device>",
        1,
    );
    let no_mapping = description(&service("Layer3Forwarding:1", "/l3f"));

    assert_eq!(read_description(LOCATION, &elsewhere), None);
    assert_eq!(read_description(LOCATION, &based_elsewhere), None);
    assert_eq!(read_description(LOCATION, &no_mapping), None);
}

#[test]
fn a_router_is_described_by_the_address_it_announced() {
    let xml = description(&service("WANIPConnection:2", "/ctl/IPConn"));
    let gateway = FakeUpstream::local().get("/desc.xml", move |_| xml.clone());

    let router = Router::described_at(&format!("{}/desc.xml", gateway.url())).unwrap();

    assert_eq!(router.control, format!("{}/ctl/IPConn", gateway.url()));
}

#[test]
fn a_router_that_is_gone_or_has_no_description_there_is_out_of_reach() {
    let gateway = FakeUpstream::local();

    for origin in [gateway.url(), "http://127.0.0.1:1".into()] {
        let described = Router::described_at(&format!("{origin}/desc.xml"));

        assert!(matches!(described, Err(Failure::Unreachable(_))), "{origin}");
    }
}

fn router_at(gateway: &FakeUpstream) -> Router {
    Router {
        control: format!("{}/ctl", gateway.url()),
        service: "urn:schemas-upnp-org:service:WANIPConnection:2".into(),
    }
}

#[test]
fn opening_asks_the_router_to_forward_a_port_to_this_machine_for_a_lease() {
    let gateway = FakeUpstream::local().post("/ctl", |_| soap("<u:AddPortMappingResponse/>"));
    let mapping = Mapping {
        outside: 443,
        inside: 4443,
        client: "192.168.1.2",
        lease: 3600,
    };

    router_at(&gateway).open(mapping).unwrap();

    let call = &gateway.requests()[0];
    assert_eq!(
        call.header("soapaction"),
        Some("\"urn:schemas-upnp-org:service:WANIPConnection:2#AddPortMapping\"")
    );
    let body = call.text();
    for field in [
        "<NewExternalPort>443</NewExternalPort>",
        "<NewProtocol>TCP</NewProtocol>",
        "<NewInternalPort>4443</NewInternalPort>",
        "<NewInternalClient>192.168.1.2</NewInternalClient>",
        "<NewLeaseDuration>3600</NewLeaseDuration>",
    ] {
        assert!(body.contains(field), "{field} missing from {body}");
    }
}

#[test]
fn a_port_another_device_holds_is_a_refusal() {
    let fault = soap(
        "<s:Fault><detail><UPnPError><errorCode>718</errorCode>\
<errorDescription>ConflictInMappingEntry</errorDescription></UPnPError></detail></s:Fault>",
    );
    let gateway = FakeUpstream::local().post("/ctl", move |_| (500, fault.clone()));
    let mapping = Mapping {
        outside: 443,
        inside: 4443,
        client: "192.168.1.2",
        lease: 3600,
    };

    let opened = router_at(&gateway).open(mapping);

    assert!(matches!(
        opened,
        Err(Failure::Refused {
            code: PORT_TAKEN,
            ..
        })
    ));
}

#[test]
fn closing_removes_the_mapping_of_that_port() {
    let gateway = FakeUpstream::local().post("/ctl", |_| soap("<u:DeletePortMappingResponse/>"));

    router_at(&gateway).close(4443).unwrap();

    let call = &gateway.requests()[0];
    assert!(
        call.header("soapaction")
            .is_some_and(|action| action.ends_with("#DeletePortMapping\""))
    );
    assert!(
        call.text()
            .contains("<NewExternalPort>4443</NewExternalPort>")
    );
}

#[test]
fn the_public_address_is_the_one_the_router_holds() {
    let gateway = FakeUpstream::local().post("/ctl", |_| {
        soap("<u:GetExternalIPAddressResponse><NewExternalIPAddress>203.0.113.7</NewExternalIPAddress></u:GetExternalIPAddressResponse>")
    });
    let silent = FakeUpstream::local().post("/ctl", |_| soap("<u:GetExternalIPAddressResponse/>"));

    assert_eq!(
        router_at(&gateway).public_address().as_deref(),
        Ok("203.0.113.7")
    );
    assert!(router_at(&silent).public_address().is_err());
}
