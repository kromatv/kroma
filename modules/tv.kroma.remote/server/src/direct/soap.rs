//! The UPnP control calls a router answers, written and read as SOAP.

use super::xml::{escape, text_of};

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Failure {
    Unreachable(String),
    Refused { code: u16, description: String },
}

pub(crate) const PORT_TAKEN: u16 = 718;
pub(crate) const PERMANENT_LEASES_ONLY: u16 = 725;

impl std::fmt::Display for Failure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Unreachable(reason) => f.write_str(reason),
            Self::Refused { code, description } => write!(f, "{description} ({code})"),
        }
    }
}

pub(crate) fn envelope(service: &str, action: &str, arguments: &[(&str, String)]) -> String {
    let fields: String = arguments
        .iter()
        .map(|(name, value)| format!("<{name}>{}</{name}>", escape(value)))
        .collect();
    format!(
        "<?xml version=\"1.0\"?>\r\n<s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" \
s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body>\
<u:{action} xmlns:u=\"{service}\">{fields}</u:{action}></s:Body></s:Envelope>\r\n"
    )
}

pub(crate) fn answer(status: u16, body: &str) -> Result<String, Failure> {
    if status == 200 {
        return Ok(body.to_string());
    }
    let code = text_of(body, "errorCode").and_then(|code| code.parse().ok());
    match code {
        Some(code) => Err(Failure::Refused {
            code,
            description: text_of(body, "errorDescription").unwrap_or_else(|| "refused".into()),
        }),
        None => Err(Failure::Unreachable(format!(
            "the router answered {status}"
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SERVICE: &str = "urn:schemas-upnp-org:service:WANIPConnection:2";

    #[test]
    fn a_call_names_its_action_in_the_service_namespace_with_each_argument_escaped() {
        let body = envelope(
            SERVICE,
            "AddPortMapping",
            &[("NewPortMappingDescription", "A&B".into())],
        );

        assert!(body.contains(&format!("<u:AddPortMapping xmlns:u=\"{SERVICE}\">")));
        assert!(body.contains("<NewPortMappingDescription>A&amp;B</NewPortMappingDescription>"));
        assert!(body.contains("</u:AddPortMapping></s:Body></s:Envelope>"));
    }

    #[test]
    fn a_router_fault_reads_as_its_upnp_error() {
        let fault = "<s:Envelope><s:Body><s:Fault><detail><UPnPError><errorCode>718</errorCode>\
<errorDescription>ConflictInMappingEntry</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>";

        let refused = answer(500, fault);

        assert_eq!(
            refused,
            Err(Failure::Refused {
                code: PORT_TAKEN,
                description: "ConflictInMappingEntry".into()
            })
        );
        assert_eq!(
            refused.unwrap_err().to_string(),
            "ConflictInMappingEntry (718)"
        );
    }

    #[test]
    fn an_answer_that_is_neither_a_success_nor_a_fault_means_the_router_is_out_of_reach() {
        assert_eq!(
            answer(404, "not found"),
            Err(Failure::Unreachable("the router answered 404".into()))
        );
        assert_eq!(answer(200, "<ok/>"), Ok("<ok/>".to_string()));
    }

    #[test]
    fn a_fault_without_a_description_is_still_a_refusal() {
        let refused = answer(500, "<errorCode>501</errorCode>");

        assert_eq!(
            refused,
            Err(Failure::Refused {
                code: 501,
                description: "refused".into()
            })
        );
    }
}
