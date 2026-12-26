//! The Rokus this server has seen, and what the channel installer did to each.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

use anyhow::{bail, Result};
use serde::Serialize;
use tracing::{info, warn};

use kroma::host::run_blocking;
use kroma::primitives::now_iso8601;

use crate::address::DeviceAddress;
use crate::installer::Outcome;
use crate::{config, discovery, ecp, installer};

const CHANNEL_ZIP: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/channel.zip"));

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct Install {
    pub status: InstallStatus,
    pub message: Option<String>,
    pub at: Option<String>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub enum InstallStatus {
    #[default]
    None,
    Installing,
    Installed,
    Failed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct Device {
    pub serial: String,
    pub name: String,
    pub model: String,
    #[serde(rename = "ip")]
    pub address: DeviceAddress,
    pub software_version: String,
    pub developer_enabled: bool,
    pub last_seen: String,
    pub install: Install,
}

pub struct Roku {
    devices: Mutex<BTreeMap<String, Device>>,
    dir: PathBuf,
}

impl Roku {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            devices: Mutex::new(BTreeMap::new()),
            dir,
        }
    }

    pub fn password(&self) -> String {
        config::read(&self.dir).dev_password
    }

    pub fn set_password(&self, password: &str) -> Result<()> {
        config::write(
            &self.dir,
            &config::Config {
                dev_password: password.trim().to_string(),
            },
        )
    }

    pub fn devices(&self) -> Vec<Device> {
        self.devices.lock().unwrap().values().cloned().collect()
    }

    pub fn remember(&self, found: &discovery::Found, info: ecp::DeviceInfo) {
        let mut devices = self.devices.lock().unwrap();
        let install = devices
            .get(&found.serial)
            .map(|d| d.install.clone())
            .unwrap_or_default();
        devices.insert(
            found.serial.clone(),
            Device {
                serial: found.serial.clone(),
                name: info.name,
                model: info.model,
                address: found.address,
                software_version: info.software_version,
                developer_enabled: info.developer_enabled,
                last_seen: now_iso8601(),
                install,
            },
        );
    }

    pub async fn scan(&self) -> &Self {
        let found = discovery::search().await.unwrap_or_else(|e| {
            warn!(error = %format!("{e:#}"), "roku: discovery failed");
            Vec::new()
        });
        self.identify(found).await
    }

    async fn identify(&self, found: Vec<discovery::Found>) -> &Self {
        for f in found {
            match device_info(f.address).await {
                Ok(info) => self.remember(&f, info),
                Err(e) => {
                    warn!(serial = %f.serial, error = %format!("{e:#}"), "roku: device-info failed")
                }
            }
        }
        self
    }

    pub async fn add(&self, address: DeviceAddress) -> Result<()> {
        let info = device_info(address).await?;
        if info.serial.is_empty() {
            bail!("{address} answered without a serial number");
        }
        let found = discovery::Found {
            serial: info.serial.clone(),
            address,
        };
        self.remember(&found, info);
        Ok(())
    }

    pub fn device(&self, serial: &str) -> Option<Device> {
        self.devices.lock().unwrap().get(serial).cloned()
    }

    fn set_install(&self, serial: &str, status: InstallStatus, message: Option<String>) {
        let install = Install {
            status,
            message,
            at: Some(now_iso8601()),
        };
        let mut devices = self.devices.lock().unwrap();
        devices
            .entry(serial.to_string())
            .and_modify(|d| d.install = install);
    }

    fn ensure_zip(&self) -> Result<PathBuf> {
        let zip = self.dir.join("channel.zip");
        if std::fs::read(&zip).ok().as_deref() != Some(CHANNEL_ZIP) {
            std::fs::create_dir_all(&self.dir)?;
            std::fs::write(&zip, CHANNEL_ZIP)?;
        }
        Ok(zip)
    }

    pub async fn install(&self, serial: &str, server_url: String) -> &Self {
        let Some(device) = self.device(serial) else {
            return self;
        };
        self.set_install(serial, InstallStatus::Installing, None);
        let refusal = match self.sideload(device.address).await {
            Ok(Outcome::Installed | Outcome::Unchanged) => None,
            Ok(Outcome::WrongPassword) => Some("password".into()),
            Ok(Outcome::Refused(why)) => Some(why),
            Err(e) => Some(format!("{e:#}")),
        };
        info!(serial, ?refusal, "roku: channel install");
        if refusal.is_some() {
            self.set_install(serial, InstallStatus::Failed, refusal);
            return self;
        }
        self.set_install(serial, InstallStatus::Installed, None);
        self.launch(serial, server_url).await
    }

    async fn sideload(&self, address: DeviceAddress) -> Result<Outcome> {
        let (password, zip) = (self.password(), self.ensure_zip()?);
        run_blocking(move || installer::install(address, &password, &zip)).await?
    }

    pub async fn launch(&self, serial: &str, server_url: String) -> &Self {
        let Some(Device { address, .. }) = self.device(serial) else {
            return self;
        };
        let launched = run_blocking(move || ecp::launch_dev(address, &server_url)).await;
        if let Err(e) = launched.unwrap_or_else(|e| Err(e.into())) {
            warn!(serial, error = %format!("{e:#}"), "roku: launch failed");
        }
        self
    }
}

async fn device_info(address: DeviceAddress) -> Result<ecp::DeviceInfo> {
    run_blocking(move || ecp::device_info(address)).await?
}

#[cfg(test)]
mod tests {
    use crate::test_support::{a_box, INFO};

    use super::*;

    const SERVER: &str = "http://192.168.1.20:4040";

    fn found(serial: &str) -> discovery::Found {
        discovery::Found {
            serial: serial.into(),
            address: DeviceAddress::parse("192.168.1.134").expect("a private address"),
        }
    }

    #[tokio::test]
    async fn a_box_is_listed_once_it_says_who_it_is() {
        let roku = Roku::new(PathBuf::from("/nowhere"));
        let named = a_box("192.168.7.1", |_| (200, INFO));
        let nameless = a_box("192.168.7.2", |_| (200, "<device-info/>"));
        let refusing = a_box("192.168.7.3", |_| (500, ""));

        let added = [
            roku.add(named).await.is_ok(),
            roku.add(nameless).await.is_ok(),
            roku.add(refusing).await.is_ok(),
        ];
        let answers = [("A1", named), ("B2", refusing)].map(|(serial, address)| discovery::Found {
            serial: serial.into(),
            address,
        });
        roku.scan().await.identify(answers.into()).await;

        assert_eq!(added, [true, false, false]);
        let serials: Vec<String> = roku.devices().into_iter().map(|d| d.serial).collect();
        assert_eq!(serials, ["A1", "P0A070000007"]);
    }

    async fn installed_on(roku: &Roku, address: DeviceAddress) -> (InstallStatus, Option<String>) {
        let serial = address.to_string();
        let found = discovery::Found {
            serial: serial.clone(),
            address,
        };
        roku.remember(&found, ecp::DeviceInfo::default());

        let install = roku.install(&serial, SERVER.into()).await.device(&serial);

        install
            .map(|d| (d.install.status, d.install.message))
            .unwrap()
    }

    #[tokio::test]
    async fn an_install_says_what_the_box_made_of_it() {
        let scratch = kroma::testing::temp_dir("roku-install");
        let roku = Roku::new(scratch.path().join("module"));
        let takes = a_box("192.168.7.4", |_| (200, "Install Success"));
        let has_it = a_box("192.168.7.5", |door| match door {
            "plugin_install" => (200, "Identical to previous version"),
            _ => (503, "the channel does not start"),
        });
        let locked = a_box("192.168.7.6", |_| (401, ""));
        let refuses = a_box("192.168.7.7", |_| (200, "Install Failure: no room"));
        std::fs::write(scratch.path().join("file"), "").unwrap();
        let without_a_folder = Roku::new(scratch.path().join("file"));

        assert_eq!(
            installed_on(&roku, takes).await,
            (InstallStatus::Installed, None)
        );
        assert_eq!(
            installed_on(&roku, has_it).await,
            (InstallStatus::Installed, None)
        );
        assert_eq!(
            installed_on(&roku, locked).await,
            (InstallStatus::Failed, Some("password".into()))
        );
        assert_eq!(
            installed_on(&roku, refuses).await,
            (
                InstallStatus::Failed,
                Some("Install Failure: no room".into())
            )
        );
        assert_eq!(
            installed_on(&without_a_folder, takes).await.0,
            InstallStatus::Failed
        );
    }

    #[test]
    fn the_wire_shape_the_console_reads_is_camel_cased() {
        let roku = Roku::new(PathBuf::from("/nowhere"));
        roku.remember(
            &found("P0A070000007"),
            ecp::DeviceInfo {
                serial: "P0A070000007".into(),
                name: "Salon".into(),
                model: "Roku Ultra".into(),
                software_version: "13.1.4".into(),
                developer_enabled: true,
            },
        );
        roku.set_install(
            "P0A070000007",
            InstallStatus::Failed,
            Some("password".into()),
        );

        let device = serde_json::to_value(roku.device("P0A070000007").unwrap()).unwrap();

        let at = device["install"]["at"].clone();
        assert_eq!(
            device,
            serde_json::json!({
                "serial": "P0A070000007",
                "name": "Salon",
                "model": "Roku Ultra",
                "ip": "192.168.1.134",
                "softwareVersion": "13.1.4",
                "developerEnabled": true,
                "lastSeen": device["lastSeen"].clone(),
                "install": { "status": "failed", "message": "password", "at": at },
            })
        );
    }

    #[tokio::test]
    async fn a_serial_no_box_answered_under_is_neither_installed_on_nor_launched() {
        let roku = Roku::new(PathBuf::from("/nowhere"));

        roku.install("ghost", SERVER.into()).await;
        roku.launch("ghost", SERVER.into()).await;

        assert!(roku.device("ghost").is_none());
        assert!(roku.devices().is_empty());
    }

    #[test]
    fn a_box_seen_again_keeps_what_the_installer_did_to_it() {
        let roku = Roku::new(PathBuf::from("/nowhere"));
        roku.remember(&found("A1"), ecp::DeviceInfo::default());
        roku.set_install("A1", InstallStatus::Installed, None);

        roku.remember(
            &found("A1"),
            ecp::DeviceInfo {
                name: "Salon".into(),
                ..Default::default()
            },
        );

        let device = roku.device("A1").unwrap();
        assert_eq!(device.name, "Salon");
        assert_eq!(device.address.to_string(), "192.168.1.134");
        assert_eq!(device.install.status, InstallStatus::Installed);
    }

    #[test]
    fn the_embedded_channel_is_a_zip_holding_a_manifest_and_the_catalogs_it_reads() {
        assert_eq!(&CHANNEL_ZIP[..2], b"PK");
        let names = String::from_utf8_lossy(CHANNEL_ZIP);
        assert!(names.contains("manifest") && names.contains("locales/fr.json"));
    }

    #[test]
    fn the_zip_is_written_once_and_rewritten_when_the_bytes_moved() {
        let scratch = kroma::testing::temp_dir("roku-zip");
        let roku = Roku::new(scratch.path().to_path_buf());

        let path = roku.ensure_zip().unwrap();
        std::fs::write(&path, b"stale").unwrap();
        roku.ensure_zip().and_then(|_| roku.ensure_zip()).unwrap();

        assert_eq!(std::fs::read(&path).unwrap(), CHANNEL_ZIP);
    }
}
