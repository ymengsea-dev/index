//! Version 1 stored cells as plain JSON (`"Doing"`, `3`, `true`, `["a", "b"]`).
//! The migration reads them back as `PropertyValue`, the type front matter uses.

use serde_json::Value;
use crate::features::note::front_matter::PropertyValue;

/// The cell as a property value. Objects are not cells, so they give `None` (and stay in the file).
pub fn cell_value(json: &Value) -> Option<PropertyValue> {
    match json {
        Value::Null => Some(PropertyValue::Null),
        Value::Bool(flag) => Some(PropertyValue::Bool(*flag)),
        Value::Number(number) => number.as_f64().map(PropertyValue::Number),
        Value::String(text) => Some(PropertyValue::Text(text.clone())),
        Value::Array(items) => Some(PropertyValue::List(
            items.iter().filter_map(cell_value).collect(),
        )),
        Value::Object(_) => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn cells_read_as_property_values() {
        let value = PropertyValue::List(vec![
            PropertyValue::Text("web".to_string()),
            PropertyValue::Number(3.0),
            PropertyValue::Bool(true),
        ]);
        assert_eq!(cell_value(&json!(["web", 3, true])), Some(value));
        assert_eq!(cell_value(&json!({ "nested": 1 })), None);
    }
}
