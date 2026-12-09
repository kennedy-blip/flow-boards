package go_flow

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"sort"
	"strings"
	"time"
)

type Trigger struct {
	Type     string `json:"type"`
	ToListID string `json:"toListId,omitempty"`
	Label    string `json:"label,omitempty"`
	Days     int    `json:"days,omitempty"`
}

type Condition struct {
	Type     string `json:"type"`
	Value    string `json:"value,omitempty"`
	MemberID string `json:"memberId,omitempty"`
	Label    string `json:"label,omitempty"`
	ListID   string `json:"listId,omitempty"`
	Priority string `json:"priority,omitempty"`
	Days     int    `json:"days,omitempty"`
}

type Action struct {
	Type     string `json:"type"`
	Completed *bool `json:"completed,omitempty"`
	Value    string `json:"value,omitempty"`
	ListID   string `json:"listId,omitempty"`
	MemberID string `json:"memberId,omitempty"`
	Label    string `json:"label,omitempty"`
	Text     string `json:"text,omitempty"`
	Date     string `json:"date,omitempty"`
	InDays   int    `json:"inDays,omitempty"`
	Priority string `json:"priority,omitempty"`
}

type Rule struct {
	ID        string      `json:"id"`
	Name      string      `json:"name"`
	Enabled   bool        `json:"enabled"`
	Trigger   Trigger     `json:"trigger"`
	Conditions []Condition `json:"conditions,omitempty"`
	Actions   []Action    `json:"actions,omitempty"`
}

type Card map[string]interface{}

type Context struct {
	Event    string    `json:"event"`
	Card     Card      `json:"card"`
	Now      time.Time `json:"-"`
	Actor    string    `json:"actor,omitempty"`
	ChecklistID string `json:"checklistId,omitempty"`
}

type RunLog struct {
	ID        string    `json:"id"`
	RuleID    string    `json:"ruleId"`
	RuleName  string    `json:"ruleName"`
	CardID    string    `json:"cardId"`
	Status    string    `json:"status"`
	Actions   []string  `json:"actions"`
	CreatedAt time.Time `json:"createdAt"`
}

type RunResult struct {
	Card      Card      `json:"card"`
	Logs      []RunLog  `json:"logs"`
	FiredRuleIDs []string `json:"firedRuleIds"`
	Changed   bool      `json:"changed"`
}

func contains(values interface{}, target string) bool {
	switch typed := values.(type) {
	case []interface{}:
		for _, value := range typed { if value == target { return true } }
	case []string:
		for _, value := range typed { if value == target { return true } }
	case string:
		return typed == target
	}
	return false
}

func cloneCard(card Card) Card {
	data, _ := json.Marshal(card)
	var copy Card
	_ = json.Unmarshal(data, &copy)
	return copy
}

func parseCardTime(value string) (time.Time, error) {
	if parsed, err := time.Parse(time.RFC3339, value); err == nil { return parsed, nil }
	return time.Parse("2006-01-02", value)
}

func appendUnique(values interface{}, target string) []interface{} {
	items, _ := values.([]interface{})
	for _, item := range items { if item == target { return items } }
	return append(items, target)
}

func triggerMatches(trigger Trigger, context Context) bool {
	card := context.Card
	switch trigger.Type {
	case "card.created": return context.Event == "card.created"
	case "card.moved": return context.Event == "card.moved" && (trigger.ToListID == "" || card["listId"] == trigger.ToListID)
	case "label.added": return context.Event == "label.added" && (trigger.Label == "" || contains(card["labels"], trigger.Label))
	case "checklist.completed": return context.Event == "checklist.completed"
	case "card.dueSoon":
		if context.Event != "card.dueSoon" || card["dueDate"] == nil { return false }
		due, err := parseCardTime(card["dueDate"].(string)); if err != nil { return false }
		days := due.Sub(context.Now).Hours()/24
		limit := trigger.Days; if limit == 0 { limit = 3 }
		return days >= -1 && days <= float64(limit)
	}
	return false
}

func conditionMatches(condition Condition, context Context) bool {
	card := context.Card
	switch condition.Type {
	case "member": return contains(card["members"], condition.MemberID)
	case "label": return contains(card["labels"], condition.Label)
	case "list": return card["listId"] == condition.ListID
	case "priority": return card["priority"] == condition.Priority
	case "dueWithinDays":
		if card["dueDate"] == nil { return false }
		due, err := parseCardTime(card["dueDate"].(string)); if err != nil { return false }
		days := due.Sub(context.Now).Hours()/24
		limit := condition.Days; if limit == 0 { limit = 3 }
		return days >= -1 && days <= float64(limit)
	}
	return false
}

func applyAction(action Action, card Card, context Context) {
	switch action.Type {
	case "move": card["listId"] = action.ListID
	case "assign":
		card["members"] = appendUnique(card["members"], action.MemberID)
	case "setDue":
		if action.Date != "" { card["dueDate"] = action.Date } else { days := action.InDays; if days == 0 { days = 1 }; card["dueDate"] = context.Now.AddDate(0, 0, days).Format(time.RFC3339) }
	case "addLabel":
		card["labels"] = appendUnique(card["labels"], action.Label)
	case "postComment":
		values, _ := card["comments"].([]interface{}); card["comments"] = append(values, map[string]interface{}{"id": newID(), "author": context.Actor, "text": action.Text, "createdAt": context.Now})
	case "markComplete":
		if action.Completed != nil { card["completed"] = *action.Completed } else { card["completed"] = true }
	case "setPriority": card["priority"] = action.Priority
	}
	card["updatedAt"] = context.Now
}

func EvaluateRule(rule Rule, context Context) (Card, *RunLog) {
	if !rule.Enabled || !triggerMatches(rule.Trigger, context) { return cloneCard(context.Card), nil }
	for _, condition := range rule.Conditions { if !conditionMatches(condition, context) { return cloneCard(context.Card), nil } }
	card := cloneCard(context.Card)
	actionNames := make([]string, 0, len(rule.Actions))
	for _, action := range rule.Actions { applyAction(action, card, context); actionNames = append(actionNames, action.Type) }
	cardID, _ := card["id"].(string)
	return card, &RunLog{ID: newID(), RuleID: rule.ID, RuleName: rule.Name, CardID: cardID, Status: "success", Actions: actionNames, CreatedAt: context.Now}
}

func RunAutomations(rules []Rule, context Context) RunResult {
	card := cloneCard(context.Card)
	result := RunResult{Card: card, Logs: []RunLog{}, FiredRuleIDs: []string{}}
	for _, rule := range rules {
		next, log := EvaluateRule(rule, Context{Event: context.Event, Card: result.Card, Now: context.Now, Actor: context.Actor})
		result.Card = next
		if log != nil { result.Logs = append(result.Logs, *log); result.FiredRuleIDs = append(result.FiredRuleIDs, rule.ID) }
	}
	before, _ := json.Marshal(context.Card); after, _ := json.Marshal(result.Card)
	result.Changed = string(before) != string(after)
	return result
}

func ValidateRules(rules []Rule) []string {
	issues := []string{}
	validTriggers := map[string]bool{"card.created": true, "card.moved": true, "card.dueSoon": true, "label.added": true, "checklist.completed": true}
	validActions := map[string]bool{"move": true, "assign": true, "setDue": true, "addLabel": true, "postComment": true, "markComplete": true, "setPriority": true}
	for _, rule := range rules {
		if strings.TrimSpace(rule.Name) == "" { issues = append(issues, "rule name is required") }
		if !validTriggers[rule.Trigger.Type] { issues = append(issues, "invalid trigger on rule "+rule.ID) }
		for _, action := range rule.Actions { if !validActions[action.Type] { issues = append(issues, "invalid action on rule "+rule.ID) } }
	}
	sort.Strings(issues)
	return issues
}

func newID() string { data := make([]byte, 16); _, _ = rand.Read(data); return hex.EncodeToString(data) }
