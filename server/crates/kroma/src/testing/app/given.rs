use serde::Serialize;
use serde_json::Value;

use super::TestApp;
use crate::prelude::*;

impl TestApp {
    /// This app, its module's settings as an admin saved them: `saved` over the
    /// defaults `module.json` declares. Panics for a setting it does not
    /// declare, and for a value the server would not save.
    ///
    /// ```ignore
    /// let app = TestApp::new(Notes).with_settings(json!({ "limit": 3 }));
    /// ```
    pub fn with_settings(self, saved: impl Serialize) -> Self {
        let Ok(Value::Object(saved)) = serde_json::to_value(saved) else {
            panic!("a module's settings are an object, one field for each setting");
        };
        if let Some(Err(refusal)) = self
            .declared
            .as_ref()
            .map(|declared| declared.admits(&saved))
        {
            panic!("{refusal}");
        }
        drop(self.host.clone().with_module_settings(saved));
        self
    }

    /// This app, over a server whose `table` holds `rows`, each an object of
    /// that row's columns. The table has the columns `module.json` names under
    /// `storage.core` and no other, so a query the server would refuse fails in
    /// the test too. Panics for a column it does not name.
    ///
    /// ```ignore
    /// let app = TestApp::new(Notes).with_core_rows(
    ///     "items",
    ///     json!([{ "id": "heat", "title": "Heat", "kind": "movie" }]),
    /// );
    /// ```
    pub fn with_core_rows(self, table: &str, rows: Value) -> Self {
        let asked = columns_of(&rows);
        let columns = match &self.declared {
            Some(declared) => declared
                .columns(table, &asked)
                .unwrap_or_else(|why| panic!("{why}")),
            None => asked.into_iter().map(str::to_string).collect(),
        };
        self.host
            .db()
            .get()
            .and_then(|db| {
                db.execute(&create(table, &columns), ())?;
                Ok(db.execute(&insert(table, &columns), (rows.to_string(),))?)
            })
            .unwrap_or_else(|failed| panic!("{table} could not be filled: {failed:#}"));
        self
    }
}

fn columns_of(rows: &Value) -> Vec<&str> {
    let mut columns: Vec<&str> = rows
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_object)
        .flat_map(|row| row.keys().map(String::as_str))
        .collect();
    columns.sort_unstable();
    columns.dedup();
    columns
}

fn create(table: &str, columns: &[String]) -> String {
    format!(
        "CREATE TABLE IF NOT EXISTS {table} ({})",
        columns.join(", ")
    )
}

fn insert(table: &str, columns: &[String]) -> String {
    let read: Vec<String> = columns
        .iter()
        .map(|column| format!("json_extract(value, '$.{column}')"))
        .collect();
    format!(
        "INSERT INTO {table} ({}) SELECT {} FROM json_each(?1)",
        columns.join(", "),
        read.join(", ")
    )
}

#[cfg(test)]
mod tests;
