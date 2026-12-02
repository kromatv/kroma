use std::path::Path;
use std::sync::Arc;

use crate::{INSTALLED_DIR, LOCALES_DIR, Supervisor, SupervisorConfig};

pub(crate) fn supervisor(dir: &Path) -> Arc<Supervisor> {
    Supervisor::new(SupervisorConfig {
        modules_dir: dir.to_path_buf(),
        core_port: 0,
        host_token: "fabric".into(),
        db_path: dir.join("db.sqlite"),
        data_dir: dir.to_path_buf(),
        reserved_ids: Vec::new(),
        server_version: "0.1.4".into(),
        core_schema: Default::default(),
        log_line: None,
    })
}

pub(crate) fn install(dir: &Path, id: &str, fields: &str) {
    let module = dir.join(INSTALLED_DIR).join(id);
    std::fs::create_dir_all(&module).unwrap();
    std::fs::write(
        module.join("module.json"),
        format!(
            r#"{{ "schemaVersion": {}, "id": "{id}", "name": "M", "version": "1.0.0", {fields} }}"#,
            kroma_module_manifest::MODULE_SCHEMA_VERSION
        ),
    )
    .unwrap();
}

pub(crate) fn ship_catalogs(dir: &Path, id: &str, catalogs: &[(&str, &str)]) {
    let locales = dir.join(INSTALLED_DIR).join(id).join(LOCALES_DIR);
    std::fs::create_dir_all(&locales).unwrap();
    for (code, json) in catalogs {
        std::fs::write(locales.join(format!("{code}.json")), json).unwrap();
    }
}
