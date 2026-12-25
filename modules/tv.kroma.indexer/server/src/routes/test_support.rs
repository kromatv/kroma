use kroma::host::HostStorage as _;
use kroma::prelude::Permission;
use kroma::testing::TestApp;
use kroma::User;
use serde_json::json;

use crate::admin::{definition_store, KIND_BUILTIN};
use crate::db::{self, IndexerRow};
use crate::IndexersModule;

pub(super) const DEFINITION: &str = "\
id: demo
name: Demo Tracker
type: public
description: A tracker for the tests
language: fr-FR
links:
  - http://127.0.0.1:1/
settings:
  - name: username
    type: text
    label: Login
  - name: password
    type: password
  - name: sort
    type: select
    options:
      seeders: Seeders
      added: Date added
caps:
  modes:
    search: [q]
search:
  rows:
    selector: tr
";

pub(super) fn admin() -> TestApp {
    TestApp::new(IndexersModule).signed_in(User::fixture().with(Permission::SettingsManage))
}

pub(super) fn with_definition(app: TestApp) -> TestApp {
    with_yaml(app, DEFINITION)
}

pub(super) fn with_yaml(app: TestApp, yaml: &str) -> TestApp {
    let dir = definition_store(app.host()).dir().to_path_buf();
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("demo.yml"), yaml).unwrap();
    app
}

pub(super) fn row(id: &str, kind: &str) -> IndexerRow {
    let builtin = kind == KIND_BUILTIN;
    IndexerRow {
        id: id.into(),
        name: id.to_uppercase(),
        url: "http://127.0.0.1:1/".into(),
        api_key: "SECRET".into(),
        categories: vec![2000],
        enabled: true,
        kind: kind.into(),
        definition_id: builtin.then(|| "demo".to_string()),
        settings: json!({ "username": "ana", "password": "hunter2" }).to_string(),
        ..IndexerRow::default()
    }
}

pub(super) fn seed(app: &TestApp, row: &IndexerRow) {
    db::insert_indexer(app.host().store(), row).unwrap();
}

pub(super) fn stored(app: &TestApp, id: &str) -> IndexerRow {
    db::find_indexer(app.host().store(), id).unwrap().unwrap()
}
