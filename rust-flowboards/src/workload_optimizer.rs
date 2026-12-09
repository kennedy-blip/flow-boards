use serde::{Deserialize, Serialize};
use std::collections::HashSet;

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Member { pub id: String, pub name: String, #[serde(default = "default_capacity")] pub capacity_per_day: f64, #[serde(default)] pub skills: Vec<String> }
fn default_capacity() -> f64 { 8.0 }
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct WorkTask { pub id: String, pub title: String, pub assignee: String, #[serde(default)] pub estimate_hours: f64, #[serde(default)] pub float: f64, #[serde(default)] pub is_critical: bool, #[serde(default)] pub required_skills: Vec<String>, #[serde(default)] pub start_date: String, #[serde(default)] pub due_date: String }
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct RebalanceRequest { pub members: Vec<Member>, pub tasks: Vec<WorkTask> }
#[derive(Debug, Clone, Serialize)]
pub struct Move { pub task_id: String, pub from: String, pub to: String, pub hours: f64, pub start_date: String }
#[derive(Debug, Clone, Serialize)]
pub struct MemberLoad { pub id: String, pub load: f64, pub capacity: f64, pub ratio: f64 }
#[derive(Debug, Clone, Serialize)]
pub struct RebalanceResult { pub members: Vec<MemberLoad>, pub tasks: Vec<WorkTask>, pub moves: Vec<Move>, pub original_variance: f64, pub variance: f64, pub improvement: f64 }

fn variance(values: &[f64]) -> f64 {
    if values.is_empty() { return 0.0; }
    let mean = values.iter().sum::<f64>() / values.len() as f64;
    values.iter().map(|value| (value - mean).powi(2)).sum()
}
fn qualified(task: &WorkTask, member: &Member) -> bool {
    let skills: HashSet<&String> = member.skills.iter().collect();
    task.required_skills.iter().all(|skill| skills.contains(skill))
}

pub fn rebalance_workload(mut request: RebalanceRequest, today: &str) -> RebalanceResult {
    let horizon_days = request.tasks.iter().map(|task| {
        let start = chrono_date(task.start_date.as_str(), today);
        let end = chrono_date(task.due_date.as_str(), &task.start_date);
        ((end - start) / 86_400.0).ceil().max(1.0)
    }).fold(1.0_f64, f64::max);
    let mut loads = vec![0.0_f64; request.members.len()];
    for task in &request.tasks {
        if let Some(index) = request.members.iter().position(|member| member.id == task.assignee) { loads[index] += task.estimate_hours; }
    }
    let original_variance = variance(&loads);
    let mut moves = Vec::new();
    let mut candidates: Vec<usize> = (0..request.tasks.len()).collect();
    candidates.sort_by(|a, b| request.tasks[*b].float.partial_cmp(&request.tasks[*a].float).unwrap().then(request.tasks[*b].id.cmp(&request.tasks[*a].id)));
    for index in candidates {
        let source_index = match request.members.iter().position(|member| member.id == request.tasks[index].assignee) { Some(value) => value, None => continue };
        let source_capacity = request.members[source_index].capacity_per_day * horizon_days;
        if loads[source_index] <= source_capacity { continue; }
        let task = request.tasks[index].clone();
        if task.is_critical && task.start_date.as_str() < today { continue; }
        let mut best: Option<(usize, f64)> = None;
        for target_index in 0..request.members.len() {
            if target_index == source_index || !qualified(&task, &request.members[target_index]) { continue; }
            let mut candidate = loads.clone();
            candidate[source_index] -= task.estimate_hours;
            candidate[target_index] += task.estimate_hours;
            let score = variance(&candidate);
            if best.map(|(_, current)| score < current).unwrap_or(true) { best = Some((target_index, score)); }
        }
        if let Some((target_index, score)) = best {
            if score < variance(&loads) - 1e-9 {
                loads[source_index] -= task.estimate_hours;
                loads[target_index] += task.estimate_hours;
                moves.push(Move { task_id: task.id.clone(), from: task.assignee.clone(), to: request.members[target_index].id.clone(), hours: task.estimate_hours, start_date: if task.is_critical { today.into() } else { task.start_date.clone() } });
                request.tasks[index].assignee = request.members[target_index].id.clone();
            }
        }
    }
    let final_variance = variance(&loads);
    let members = request.members.iter().enumerate().map(|(index, member)| {
        let capacity = member.capacity_per_day * horizon_days;
        MemberLoad { id: member.id.clone(), load: loads[index], capacity, ratio: if capacity > 0.0 { loads[index] / capacity } else if loads[index] > 0.0 { f64::INFINITY } else { 0.0 } }
    }).collect();
    RebalanceResult { members, tasks: request.tasks, moves, original_variance, variance: final_variance, improvement: original_variance - final_variance }
}

fn chrono_date(value: &str, fallback: &str) -> f64 {
    if value.len() < 10 { return chrono_date(fallback, "1970-01-01"); }
    let year: i32 = value[0..4].parse().unwrap_or(1970);
    let month: i32 = value[5..7].parse().unwrap_or(1);
    let day: i32 = value[8..10].parse().unwrap_or(1);
    // Days-from-civil, Howard Hinnant's deterministic Gregorian algorithm.
    let y = year - if month <= 2 { 1 } else { 0 };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = month + if month > 2 { -3 } else { 9 };
    let doy = (153 * mp + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    (era * 146_097 + doe - 719_468) as f64 * 86_400.0
}

#[derive(Debug, Clone, Serialize)]
pub struct ParsedTask { pub title: String, pub assignee: Option<String>, pub due_date: Option<String>, pub estimate_hours: Option<f64>, pub labels: Vec<String>, pub priority: Option<String>, pub recurrence: Option<String> }

pub fn parse_task_nl(input: &str, base_date: &str) -> ParsedTask {
    let text = input.trim();
    let estimate = extract_estimate(text);
    let due = extract_due(text, base_date);
    let labels: Vec<String> = text.split_whitespace().filter_map(|token| token.strip_prefix('#')).map(|value| value.to_lowercase()).collect();
    let priority = ["urgent", "high", "medium", "low"].iter().find(|value| text.to_lowercase().contains(&format!("!{}", value))).map(|value| value.to_string());
    let recurrence = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].iter().find(|day| text.to_lowercase().contains(&format!("every {}", day))).map(|day| format!("Every {}", day));
    let assignee = text.split_whitespace().find_map(|token| token.strip_prefix('@').map(|value| value.to_string())).or_else(|| {
        let lower = text.to_lowercase();
        if let Some(index) = lower.find(" with ") { text[index + 6..].split_whitespace().next().map(|value| value.to_string()) } else { None }
    });
    let mut title = text.to_string();
    for token in [due.as_ref().map(|(_, token)| token.as_str()), estimate.as_ref().map(|(_, token)| token.as_str()), recurrence.as_ref().map(|value| match value.as_str() { "Every monday" => Some("every Monday"), "Every tuesday" => Some("every Tuesday"), "Every wednesday" => Some("every Wednesday"), "Every thursday" => Some("every Thursday"), "Every friday" => Some("every Friday"), "Every saturday" => Some("every Saturday"), "Every sunday" => Some("every Sunday"), _ => None }).flatten()].into_iter().flatten() { title = title.replace(token, " "); }
    if let Some(name) = &assignee { title = title.replace(&format!("@{}", name), " "); title = title.replace(&format!("with {}", name), " "); }
    for label in &labels { title = title.replace(&format!("#{}", label), " "); }
    if let Some(value) = &priority { title = title.replace(&format!("!{}", value), " "); }
    let title = title.split_whitespace().collect::<Vec<_>>().join(" ");
    ParsedTask { title, assignee, due_date: due.map(|(date, _)| date), estimate_hours: estimate.map(|(hours, _)| hours), labels, priority, recurrence }
}

fn extract_estimate(text: &str) -> Option<(f64, String)> {
    for (index, token) in text.split_whitespace().enumerate() {
        let clean = token.trim_matches(|character: char| !character.is_alphanumeric() && character != '.').to_lowercase();
        let numeric = match clean.chars().take_while(|character| character.is_ascii_digit() || *character == '.').collect::<String>().parse::<f64>().ok() {
            Some(value) => value,
            None => continue,
        };
        let hours = if clean.ends_with('d') || clean.starts_with(numeric.as_str()) && clean.contains("day") { numeric * 8.0 } else { numeric };
        if clean.ends_with('h') || clean.contains("hour") || clean.ends_with('d') || clean.contains("day") {
            return Some((hours, text.split_whitespace().nth(index).unwrap().to_string()));
        }
    }
    None
}

fn extract_due(text: &str, base_date: &str) -> Option<(String, String)> {
    let lower = text.to_lowercase();
    if lower.contains("tomorrow") { return Some((add_days(base_date, 1), "tomorrow".into())); }
    if lower.contains("today") { return Some((base_date.into(), "today".into())); }
    if let Some(index) = lower.find("next ") {
        let rest = &text[index + 5..];
        let weekday = rest.split_whitespace().next()?.to_lowercase();
        let target = match weekday.as_str() { "monday" | "mon" => 1, "tuesday" | "tue" | "tues" => 2, "wednesday" | "wed" => 3, "thursday" | "thu" | "thur" | "thurs" => 4, "friday" | "fri" => 5, "saturday" | "sat" => 6, "sunday" | "sun" => 0, _ => return None };
        let base = days_from_date(base_date);
        let current_weekday = ((base + 4).rem_euclid(7)) as i32;
        let delta = ((target - current_weekday + 7) % 7).max(1);
        return Some((date_from_days(base + delta as f64), format!("next {}", rest.split_whitespace().next().unwrap())));
    }
    None
}
fn days_from_date(value: &str) -> f64 { chrono_date(value, "1970-01-01") / 86_400.0 }
fn add_days(value: &str, amount: i32) -> String { date_from_days(days_from_date(value) + amount as f64) }
fn date_from_days(days: f64) -> String {
    let z = days.floor() + 719_468.0;
    let era = (z / 146_097.0).floor();
    let doe = z - era * 146_097.0;
    let yoe = ((doe - doe / 1460.0 + doe / 36_524.0 - doe / 146_096.0) / 365.0).floor();
    let mut year = yoe + era * 400.0;
    let doy = doe - (365.0 * yoe + yoe / 4.0 - yoe / 100.0);
    let mp = ((5.0 * doy + 2.0) / 153.0).floor();
    let day = doy - (153.0 * mp + 2.0) / 5.0 + 1.0;
    let month = mp + if mp < 10.0 { 3.0 } else { -9.0 };
    if month <= 2.0 { year += 1.0; }
    format!("{:04}-{:02}-{:02}", year as i32, month as i32, day as i32)
}
