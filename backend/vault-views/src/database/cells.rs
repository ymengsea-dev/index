//! Cells are stored as plain JSON (`"Doing"`, `3`, `true`, `["a", "b"]`) so the file
//! reads well by hand. The engine works with `PropertyValue`, the same type as front matter.

use serde_json::{Number, Value};
use vault_core::PropertyValue;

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

/// The JSON written for `value`. Whole numbers are written without `.0`.
pub fn cell_json(value: &PropertyValue) -> Value {
    match value {
        PropertyValue::Null => Value::Null,
        PropertyValue::Bool(flag) => Value::Bool(*flag),
        PropertyValue::Number(number) => number_json(*number),
        PropertyValue::Text(text) => Value::String(text.clone()),
        PropertyValue::List(items) => Value::Array(items.iter().map(cell_json).collect()),
    }
}

fn number_json(number: f64) -> Value {
    let whole = number.fract() == 0.0 && number.abs() < 1e15;
    if whole {
        // Checked above: the value is whole and well inside the i64 range.
        #[allow(clippy::cast_possible_truncation)]
        return Value::from(number as i64);
    }
    Number::from_f64(number).map_or(Value::Null, Value::Number)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn cells_round_trip_as_plain_json() {
        let value = PropertyValue::List(vec![
            PropertyValue::Text("web".to_string()),
            PropertyValue::Number(3.0),
            PropertyValue::Number(2.5),
            PropertyValue::Bool(true),
        ]);
        let written = cell_json(&value);
        assert_eq!(written, json!(["web", 3, 2.5, true]));
        assert_eq!(cell_value(&written), Some(value));
        assert_eq!(cell_value(&json!({ "nested": 1 })), None);
    }
}
