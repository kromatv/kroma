//! What a module's action route takes and answers. An entry of an action slot
//! in `module.json` names its `call`, which the core POSTs an [`ActionCall`]
//! to when a viewer runs the entry:
//!
//! ```ignore
//! #[kroma::post("/actions/find-subtitles")]
//! async fn find_subtitles(ctx: Ctx, user: User, call: ActionCall) -> kroma::Result<ActionResult> {
//!     let found = search(&call.id).await?;
//!     Ok(ActionResult::notice("actions.found").with("count", found.len()))
//! }
//! ```

use serde_json::{Value, json};

pub use kroma_module_wire::{ActionCall, ActionNotice, ActionResult, TitleKind};

use crate::routes::{Types, Wire, field, object, one_of, skippable};

impl Wire for TitleKind {
    fn schema(types: &mut Types) -> Value {
        types.named("TitleKind", std::any::type_name::<Self>(), |_| {
            one_of(&["movie", "show", "episode"])
        })
    }
}

impl Wire for ActionCall {
    fn schema(types: &mut Types) -> Value {
        types.named("ActionCall", std::any::type_name::<Self>(), |types| {
            object(vec![
                field::<String>(types, "slot"),
                field::<TitleKind>(types, "kind"),
                field::<String>(types, "id"),
            ])
        })
    }
}

impl Wire for ActionNotice {
    fn schema(types: &mut Types) -> Value {
        types.named("ActionNotice", std::any::type_name::<Self>(), |types| {
            object(vec![
                field::<String>(types, "key"),
                skippable::<std::collections::BTreeMap<String, Value>>(types, "params"),
            ])
        })
    }
}

impl Wire for ActionResult {
    fn schema(types: &mut Types) -> Value {
        types.named("ActionResult", std::any::type_name::<Self>(), |types| {
            json!({ "anyOf": [
                object(vec![field::<ActionNotice>(types, "notice")]),
                object(vec![field::<String>(types, "open")]),
                object(vec![field::<bool>(types, "refresh")]),
            ] })
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Answer;

    #[test]
    fn a_call_is_described_with_its_kind_as_a_named_enum() {
        let mut types = Types::default();

        let described = ActionCall::schema(&mut types);

        assert_eq!(described, json!({ "$ref": "#/types/ActionCall" }));
        let named = types.into_map();
        assert_eq!(
            named["TitleKind"],
            json!({ "enum": ["movie", "show", "episode"] })
        );
        assert_eq!(
            named["ActionCall"],
            json!({
                "type": "object",
                "properties": {
                    "slot": { "type": "string" },
                    "kind": { "$ref": "#/types/TitleKind" },
                    "id": { "type": "string" },
                },
                "required": ["slot", "kind", "id"],
            })
        );
    }

    #[test]
    fn a_result_is_described_as_one_of_its_three_answers() {
        let mut types = Types::default();

        ActionResult::describe(&mut types);

        let named = types.into_map();
        let answers: Vec<&Value> = named["ActionResult"]["anyOf"]
            .as_array()
            .unwrap()
            .iter()
            .map(|answer| &answer["required"][0])
            .collect();
        assert_eq!(
            answers,
            [&json!("notice"), &json!("open"), &json!("refresh")]
        );
        assert_eq!(named["ActionNotice"]["required"], json!(["key"]));
    }
}
