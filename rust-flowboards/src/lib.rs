mod critical_path;
mod workload_optimizer;

pub use critical_path::*;
pub use workload_optimizer::*;

#[cfg(feature = "wasm")]
mod wasm_api {
    use super::*;
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen(js_name = computeCriticalPath)]
    pub fn compute_critical_path_js(json: &str) -> Result<String, JsValue> {
        let tasks: Vec<Task> = serde_json::from_str(json).map_err(|e| JsValue::from_str(&e.to_string()))?;
        serde_json::to_string(&compute_critical_path(tasks)).map_err(|e| JsValue::from_str(&e.to_string()))
    }

    #[wasm_bindgen(js_name = parseTaskNl)]
    pub fn parse_task_nl_js(input: &str, base_date: &str) -> Result<String, JsValue> {
        let parsed = parse_task_nl(input, base_date);
        serde_json::to_string(&parsed).map_err(|e| JsValue::from_str(&e.to_string()))
    }

    #[wasm_bindgen(js_name = rebalanceWorkload)]
    pub fn rebalance_workload_js(json: &str, today: &str) -> Result<String, JsValue> {
        let request: RebalanceRequest = serde_json::from_str(json).map_err(|e| JsValue::from_str(&e.to_string()))?;
        serde_json::to_string(&rebalance_workload(request, today)).map_err(|e| JsValue::from_str(&e.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cpm_golden_vector() {
        let tasks = vec![
            Task { id: "A".into(), duration: 2.0, dependencies: vec![] },
            Task { id: "B".into(), duration: 3.0, dependencies: vec![Dependency { id: "A".into(), kind: "FS".into(), lag: 0.0 }] },
            Task { id: "C".into(), duration: 1.0, dependencies: vec![Dependency { id: "A".into(), kind: "FS".into(), lag: 0.0 }] },
            Task { id: "D".into(), duration: 4.0, dependencies: vec![Dependency { id: "B".into(), kind: "FS".into(), lag: 0.0 }, Dependency { id: "C".into(), kind: "FS".into(), lag: 0.0 }] },
            Task { id: "E".into(), duration: 2.0, dependencies: vec![Dependency { id: "D".into(), kind: "FS".into(), lag: 0.0 }] },
            Task { id: "F".into(), duration: 1.0, dependencies: vec![Dependency { id: "A".into(), kind: "FS".into(), lag: 0.0 }] },
        ];
        let result = compute_critical_path(tasks);
        assert!(result.valid);
        assert_eq!(result.duration, 11.0);
        assert_eq!(result.critical_path, vec!["A", "B", "D", "E"]);
    }

    #[test]
    fn nl_golden_vector() {
        let result = parse_task_nl("Review spec with Ana next Tuesday 2h #high", "2026-01-07");
        assert_eq!(result.title, "Review spec");
        assert_eq!(result.assignee.as_deref(), Some("Ana"));
        assert_eq!(result.due_date.as_deref(), Some("2026-01-13"));
        assert_eq!(result.estimate_hours, Some(2.0));
        assert!(result.labels.contains(&"high".to_string()));
    }
}
