package go_flow

import (
	"encoding/json"
	"os"
	"testing"
	"time"
)

func TestAutomationGoldenVector(t *testing.T) {
	data, err := os.ReadFile("../tests/fixtures/golden-vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		Automation struct {
			Rule  Rule   `json:"rule"`
			Card  Card   `json:"card"`
			Event string `json:"event"`
		} `json:"automation"`
	}
	if err := json.Unmarshal(data, &fixture); err != nil {
		t.Fatal(err)
	}
	result := RunAutomations([]Rule{fixture.Automation.Rule}, Context{
		Event: fixture.Automation.Event,
		Card:  fixture.Automation.Card,
		Now:   time.Date(2026, 1, 7, 10, 0, 0, 0, time.UTC),
		Actor: "test",
	})
	if result.Card["listId"] != "doing" {
		t.Fatalf("listId = %v, want doing", result.Card["listId"])
	}
	if !contains(result.Card["labels"], "triaged") {
		t.Fatalf("labels = %v, want triaged", result.Card["labels"])
	}
	if len(result.Logs) != 1 || !result.Changed {
		t.Fatalf("logs = %d, changed = %v", len(result.Logs), result.Changed)
	}
}

func TestRuleValidation(t *testing.T) {
	issues := ValidateRules([]Rule{{ID: "bad", Trigger: Trigger{Type: "unknown"}}})
	if len(issues) != 2 {
		t.Fatalf("issues = %v, want name and trigger errors", issues)
	}
}
