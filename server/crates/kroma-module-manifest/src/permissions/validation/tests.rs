use serde_json::json;

use super::*;

fn problem(block: Value) -> Option<String> {
    serde_json::from_value::<Permissions>(block)
        .unwrap()
        .problem()
}

fn connect(entry: Value) -> Option<String> {
    problem(json!({ "net": { "connect": [entry] } }))
}

fn listen(entry: Value) -> Option<String> {
    problem(json!({ "net": { "listen": [entry] } }))
}

fn refused<'a>(names: &[&'a str], accepts: fn(&str) -> bool) -> Vec<&'a str> {
    names
        .iter()
        .copied()
        .filter(|name| !accepts(name))
        .collect()
}

const NONE: [&str; 0] = [];

#[test]
fn a_well_formed_block_has_no_problem() {
    let block = json!({
        "net": {
            "connect": [
                { "purpose": "torrent-file", "to": ["public", "lan"], "ports": [80, 443] },
                { "purpose": "seal-check", "to": ["setting:vpnCheckUrl"] }
            ],
            "listen": [
                { "purpose": "peers", "port": "setting:rqbitPort" },
                { "purpose": "web", "port": 65535, "count": 16 },
                { "purpose": "web", "port": 1, "count": 1 }
            ]
        },
        "run": ["yt-dlp"],
        "env": ["HTTP_PROXY"]
    });

    assert_eq!(problem(block), None);
    assert_eq!(problem(json!({})), None);
}

#[test]
fn each_unusable_connection_is_named() {
    assert_eq!(
        connect(json!({ "purpose": "Peers", "to": ["public"] })).unwrap(),
        "net.connect: \"Peers\" is not a purpose name (a-z, 0-9, -)"
    );
    assert_eq!(
        connect(json!({ "purpose": "peers", "to": [] })).unwrap(),
        "net.connect \"peers\": `to` names no destination"
    );
    assert_eq!(
        connect(json!({ "purpose": "peers", "to": ["lan", "anywhere"] })).unwrap(),
        "net.connect \"peers\": \"anywhere\" is not a destination"
    );
    assert_eq!(
        connect(json!({ "purpose": "peers", "to": ["public"], "ports": [80, 0] })).unwrap(),
        "net.connect \"peers\": port 0 is not a port"
    );
}

#[test]
fn each_unusable_listener_is_named() {
    assert_eq!(
        listen(json!({ "purpose": "2nd", "port": 80 })).unwrap(),
        "net.listen: \"2nd\" is not a purpose name (a-z, 0-9, -)"
    );
    for port in [
        json!(0),
        json!(65536),
        json!("8080"),
        json!("setting:"),
        json!(true),
    ] {
        assert_eq!(
            listen(json!({ "purpose": "web", "port": port })).unwrap(),
            "net.listen \"web\": port must be 1-65535 or setting:<key>",
            "{port}"
        );
    }
    for count in [0, 17] {
        assert_eq!(
            listen(json!({ "purpose": "web", "port": 80, "count": count })).unwrap(),
            "net.listen \"web\": count must be 1-16",
            "{count}"
        );
    }
}

#[test]
fn each_unusable_program_and_variable_is_named() {
    assert_eq!(
        problem(json!({ "run": ["yt-dlp", "/usr/bin/curl"] })).unwrap(),
        "run: \"/usr/bin/curl\" must be a bare binary name, not a path"
    );
    assert_eq!(
        problem(json!({ "env": ["PATH", "path"] })).unwrap(),
        "env: \"path\" is not an environment variable name"
    );
}

#[test]
fn the_first_problem_of_several_is_the_one_named() {
    let block = json!({
        "net": {
            "connect": [{ "purpose": "peers", "to": [] }],
            "listen": [{ "purpose": "web", "port": 0 }]
        },
        "run": ["/bin/sh"]
    });

    assert!(problem(block).unwrap().starts_with("net.connect"));
}

#[test]
fn a_purpose_is_a_short_lowercase_slug() {
    let longest = "p".repeat(32);
    let too_long = "p".repeat(33);

    assert_eq!(
        refused(&["p", "seal-check", "p2p", &longest], is_purpose),
        NONE
    );
    let wrong = ["", "2p", "-p", "p_2", "pEers", &too_long];
    assert_eq!(refused(&wrong, is_purpose), wrong);
}

#[test]
fn a_destination_is_a_network_a_setting_or_a_host_with_a_dot() {
    let longest = format!("{}.{}", "a".repeat(126), "b".repeat(126));
    let too_long = format!("{longest}c");

    let right = [
        "public",
        "lan",
        "setting:vpn.check_Url2",
        "example.org",
        "*.example.org",
        "a-1.example.org",
        &longest,
    ];
    assert_eq!(refused(&right, is_destination), NONE);
    let wrong = [
        "",
        "*.",
        "localhost",
        "setting:",
        "setting:vpn-url",
        "example..org",
        ".org",
        "Example.org",
        "my_host.org",
        "https://example.org",
        &too_long,
    ];
    assert_eq!(refused(&wrong, is_destination), wrong);
}

#[test]
fn a_program_is_named_without_its_folder() {
    assert_eq!(refused(&["yt-dlp", "ffmpeg.exe"], is_binary_name), NONE);
    let wrong = ["", ".", "..", "bin/yt-dlp", "/bin/sh"];
    assert_eq!(refused(&wrong, is_binary_name), wrong);
}

#[test]
fn a_variable_is_written_in_capitals() {
    assert_eq!(refused(&["PATH", "_X1", "LANG_2"], is_env_name), NONE);
    let wrong = ["", "2ND", "Path", "MY-VAR", "MY VAR"];
    assert_eq!(refused(&wrong, is_env_name), wrong);
}
