use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Dependency {
    pub id: String,
    #[serde(default = "default_kind", alias = "type")]
    pub kind: String,
    #[serde(default)]
    pub lag: f64,
}
fn default_kind() -> String { "FS".into() }
fn default_duration() -> f64 { 1.0 }

impl Dependency {
    pub fn relation(&self) -> &str {
        match self.kind.to_uppercase().as_str() { "SS" => "SS", "FF" => "FF", "SF" => "SF", _ => "FS" }
    }
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Task {
    pub id: String,
    #[serde(default = "default_duration")]
    pub duration: f64,
    #[serde(default)]
    pub dependencies: Vec<Dependency>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskTiming {
    pub id: String,
    pub duration: f64,
    pub es: f64,
    pub ef: f64,
    pub ls: f64,
    pub lf: f64,
    pub total_float: f64,
    pub is_critical: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct CriticalPathResult {
    pub valid: bool,
    pub error: Option<String>,
    pub cycles: Vec<String>,
    pub duration: f64,
    pub tasks: Vec<TaskTiming>,
    pub critical_path: Vec<String>,
}

fn round(value: f64) -> f64 { (value * 1_000_000.0).round() / 1_000_000.0 }

pub fn compute_critical_path(tasks: Vec<Task>) -> CriticalPathResult {
    let ids: HashSet<String> = tasks.iter().map(|task| task.id.clone()).collect();
    let mut indegree: HashMap<String, usize> = tasks.iter().map(|task| (task.id.clone(), 0)).collect();
    let mut successors: HashMap<String, Vec<String>> = tasks.iter().map(|task| (task.id.clone(), vec![])).collect();
    for task in &tasks {
        for dependency in &task.dependencies {
            if !ids.contains(&dependency.id) {
                return CriticalPathResult { valid: false, error: Some("Missing dependency".into()), cycles: vec![], duration: 0.0, tasks: vec![], critical_path: vec![] };
            }
            *indegree.get_mut(&task.id).unwrap() += 1;
            successors.get_mut(&dependency.id).unwrap().push(task.id.clone());
        }
    }
    let mut queue: Vec<String> = indegree.iter().filter(|(_, degree)| **degree == 0).map(|(id, _)| id.clone()).collect();
    queue.sort();
    let mut order = Vec::new();
    while !queue.is_empty() {
        let id = queue.remove(0);
        order.push(id.clone());
        for successor in successors.get(&id).unwrap_or(&vec![]) {
            let degree = indegree.get_mut(successor).unwrap();
            *degree -= 1;
            if *degree == 0 { queue.push(successor.clone()); queue.sort(); }
        }
    }
    if order.len() != tasks.len() {
        return CriticalPathResult { valid: false, error: Some("Dependency cycle detected".into()), cycles: tasks.iter().filter(|task| !order.contains(&task.id)).map(|task| task.id.clone()).collect(), duration: 0.0, tasks: vec![], critical_path: vec![] };
    }
    let task_map: HashMap<String, Task> = tasks.iter().cloned().map(|task| (task.id.clone(), task)).collect();
    let mut timing: HashMap<String, (f64, f64)> = HashMap::new();
    for id in &order {
        let task = &task_map[id];
        let mut es = 0.0_f64;
        for dependency in &task.dependencies {
            let (parent_es, parent_ef) = timing[&dependency.id];
            let constraint = match dependency.relation() {
                "SS" => parent_es + dependency.lag,
                "FF" => parent_ef + dependency.lag - task.duration,
                "SF" => parent_es + dependency.lag - task.duration,
                _ => parent_ef + dependency.lag,
            };
            es = es.max(constraint);
        }
        timing.insert(id.clone(), (round(es), round(es + task.duration.max(0.0))));
    }
    let finish = timing.values().map(|(_, ef)| *ef).fold(0.0_f64, f64::max);
    let mut latest: HashMap<String, (f64, f64)> = HashMap::new();
    for id in order.iter().rev() {
        let task = &task_map[id];
        let mut lf = finish;
        for successor_id in successors.get(id).unwrap_or(&vec![]) {
            let successor = &task_map[successor_id];
            let dependency = successor.dependencies.iter().find(|entry| entry.id == *id).unwrap();
            let (child_ls, child_lf) = latest[successor_id];
            let constraint = match dependency.relation() {
                "SS" => child_ls + dependency.lag,
                "FF" => child_lf + dependency.lag,
                "SF" => child_lf - task.duration + dependency.lag,
                _ => child_ls + dependency.lag,
            };
            lf = lf.min(constraint);
        }
        latest.insert(id.clone(), (round(lf - task.duration.max(0.0)), round(lf)));
    }
    let mut output: Vec<TaskTiming> = tasks.iter().map(|task| {
        let (es, ef) = timing[&task.id];
        let (ls, lf) = latest[&task.id];
        let total_float = round(ls - es);
        TaskTiming { id: task.id.clone(), duration: task.duration.max(0.0), es, ef, ls, lf, total_float, is_critical: total_float.abs() < 0.000001 }
    }).collect();
    output.sort_by(|a, b| a.es.partial_cmp(&b.es).unwrap().then(a.id.cmp(&b.id)));
    let critical: HashSet<String> = output.iter().filter(|task| task.is_critical).map(|task| task.id.clone()).collect();
    let mut critical_path = Vec::new();
    let mut cursor = output.iter().find(|task| task.is_critical).map(|task| task.id.clone());
    while let Some(id) = cursor {
        if critical_path.contains(&id) { break; }
        critical_path.push(id.clone());
        cursor = successors.get(&id).unwrap_or(&vec![]).iter().filter(|child| critical.contains(*child)).min_by(|a, b| timing[*a].0.partial_cmp(&timing[*b].0).unwrap().then(a.cmp(b))).cloned();
    }
    CriticalPathResult { valid: true, error: None, cycles: vec![], duration: finish, tasks: output, critical_path }
}
