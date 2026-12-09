package hooks_test

import (
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tests"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"

	"github.com/ReinforceZwei/personal-subscription-record/server/hooks"
	_ "github.com/ReinforceZwei/personal-subscription-record/server/migrations"
)

func seedRecurringFixtures(t *testing.T, app core.App) (user, account, category, payee, tag *core.Record) {
	t.Helper()

	usersCol, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatalf("find users collection: %v", err)
	}
	user = core.NewRecord(usersCol)
	user.Set("email", "recurring-test@example.com")
	user.SetPassword("password123456")
	if err := app.Save(user); err != nil {
		t.Fatalf("save user: %v", err)
	}

	accountsCol, err := app.FindCollectionByNameOrId("accounts")
	if err != nil {
		t.Fatalf("find accounts collection: %v", err)
	}
	account = core.NewRecord(accountsCol)
	account.Set("userId", user.Id)
	account.Set("name", "Main Bank")
	account.Set("currency", "USD")
	account.Set("enabled", true)
	if err := app.Save(account); err != nil {
		t.Fatalf("save account: %v", err)
	}

	catsCol, err := app.FindCollectionByNameOrId("categories")
	if err != nil {
		t.Fatalf("find categories collection: %v", err)
	}
	category = core.NewRecord(catsCol)
	category.Set("userId", user.Id)
	category.Set("name", "Subscriptions")
	category.Set("enabled", true)
	if err := app.Save(category); err != nil {
		t.Fatalf("save category: %v", err)
	}

	payeesCol, err := app.FindCollectionByNameOrId("payees")
	if err != nil {
		t.Fatalf("find payees collection: %v", err)
	}
	payee = core.NewRecord(payeesCol)
	payee.Set("userId", user.Id)
	payee.Set("name", "Netflix")
	payee.Set("enabled", true)
	if err := app.Save(payee); err != nil {
		t.Fatalf("save payee: %v", err)
	}

	tagsCol, err := app.FindCollectionByNameOrId("tags")
	if err != nil {
		t.Fatalf("find tags collection: %v", err)
	}
	tag = core.NewRecord(tagsCol)
	tag.Set("userId", user.Id)
	tag.Set("name", "entertainment")
	tag.Set("enabled", true)
	if err := app.Save(tag); err != nil {
		t.Fatalf("save tag: %v", err)
	}

	return user, account, category, payee, tag
}

func newPlanRecord(t *testing.T, app core.App, user, account, category *core.Record, name, rruleStr string, nextDue time.Time, autoCreate, enabled bool) *core.Record {
	t.Helper()

	plansCol, err := app.FindCollectionByNameOrId("recurringPlans")
	if err != nil {
		t.Fatalf("find recurringPlans collection: %v", err)
	}
	dt, err := types.ParseDateTime(nextDue.UTC())
	if err != nil {
		t.Fatalf("parse nextDueDate: %v", err)
	}

	plan := core.NewRecord(plansCol)
	plan.Set("userId", user.Id)
	plan.Set("name", name)
	plan.Set("type", "expense")
	plan.Set("amount", 1599)
	plan.Set("currency", "USD")
	plan.Set("accountId", account.Id)
	plan.Set("categoryId", category.Id)
	plan.Set("rrule", rruleStr)
	plan.Set("nextDueDate", dt)
	plan.Set("autoCreate", autoCreate)
	plan.Set("enabled", enabled)
	return plan
}

func TestRecurringPlanRRuleValidation(t *testing.T) {
	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("create test app: %v", err)
	}
	defer app.Cleanup()

	hooks.NewRecurringHooks().Register(app)
	user, account, category, _, _ := seedRecurringFixtures(t, app)

	due := time.Date(2026, 4, 15, 0, 0, 0, 0, time.UTC)

	invalidPlan := newPlanRecord(t, app, user, account, category, "Bad Plan", "NOT_A_VALID_RRULE", due, true, true)
	if err := app.Save(invalidPlan); err == nil {
		t.Fatal("expected error saving plan with invalid rrule, got nil")
	}

	validPlan := newPlanRecord(t, app, user, account, category, "Good Plan", "FREQ=MONTHLY;BYMONTHDAY=15", due, true, true)
	if err := app.Save(validPlan); err != nil {
		t.Fatalf("expected valid plan to save, got: %v", err)
	}

	validPlan.Set("rrule", "FREQ=INVALID_FREQ")
	if err := app.Save(validPlan); err == nil {
		t.Fatal("expected error updating plan with invalid rrule, got nil")
	}
}

func TestProcessDueRecurringPlans(t *testing.T) {
	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("create test app: %v", err)
	}
	defer app.Cleanup()

	hooks.NewRecurringHooks().Register(app)
	user, account, category, payee, tag := seedRecurringFixtures(t, app)

	dueToday := time.Date(2026, 4, 15, 0, 0, 0, 0, time.UTC)
	dueTomorrow := time.Date(2026, 4, 16, 0, 0, 0, 0, time.UTC)

	plan1 := newPlanRecord(t, app, user, account, category, "Netflix", "FREQ=MONTHLY;BYMONTHDAY=15", dueToday, true, true)
	plan1.Set("description", "Plan note should not be copied")
	plan1.Set("transactionName", "Netflix Monthly")
	plan1.Set("transactionDescription", "Streaming service")
	plan1.Set("payeeId", payee.Id)
	plan1.Set("tagIds", []string{tag.Id})
	if err := app.Save(plan1); err != nil {
		t.Fatalf("save plan1: %v", err)
	}

	plan2 := newPlanRecord(t, app, user, account, category, "Gym Membership", "FREQ=WEEKLY;INTERVAL=2", dueToday, true, true)
	if err := app.Save(plan2); err != nil {
		t.Fatalf("save plan2: %v", err)
	}

	// Non-auto plan due today: should NOT be materialized by cron.
	planManual := newPlanRecord(t, app, user, account, category, "Salary", "FREQ=MONTHLY;BYMONTHDAY=15", dueToday, false, true)
	if err := app.Save(planManual); err != nil {
		t.Fatalf("save planManual: %v", err)
	}

	// Disabled auto plan due today: should NOT be materialized.
	planDisabled := newPlanRecord(t, app, user, account, category, "Paused", "FREQ=MONTHLY;BYMONTHDAY=15", dueToday, true, false)
	if err := app.Save(planDisabled); err != nil {
		t.Fatalf("save planDisabled: %v", err)
	}

	// Future auto plan: should NOT be materialized.
	planFuture := newPlanRecord(t, app, user, account, category, "Future", "FREQ=MONTHLY;BYMONTHDAY=16", dueTomorrow, true, true)
	if err := app.Save(planFuture); err != nil {
		t.Fatalf("save planFuture: %v", err)
	}

	now := time.Date(2026, 4, 15, 12, 0, 0, 0, time.UTC)
	count, err := hooks.ProcessDueRecurringPlans(app, now)
	if err != nil {
		t.Fatalf("ProcessDueRecurringPlans failed: %v", err)
	}
	if count != 2 {
		t.Fatalf("expected 2 plans processed, got %d", count)
	}

	txs, err := app.FindRecordsByFilter("transactions", "", "created", 0, 0)
	if err != nil {
		t.Fatalf("find transactions: %v", err)
	}
	if len(txs) != 2 {
		t.Fatalf("expected 2 transactions, got %d", len(txs))
	}

	txByPlan := map[string]*core.Record{}
	for _, tx := range txs {
		txByPlan[tx.GetString("recurringPlanId")] = tx
	}

	tx1 := txByPlan[plan1.Id]
	if tx1 == nil {
		t.Fatalf("missing transaction for plan1")
	}
	if tx1.GetString("name") != "Netflix Monthly" {
		t.Errorf("expected tx1 name %q, got %q", "Netflix Monthly", tx1.GetString("name"))
	}
	if tx1.GetString("description") != "Streaming service" {
		t.Errorf("expected tx1 description %q, got %q", "Streaming service", tx1.GetString("description"))
	}
	if tx1.GetInt("amount") != 1599 {
		t.Errorf("expected tx1 amount 1599, got %d", tx1.GetInt("amount"))
	}
	if tx1.GetString("payeeId") != payee.Id {
		t.Errorf("expected tx1 payeeId %q, got %q", payee.Id, tx1.GetString("payeeId"))
	}
	if tags := tx1.GetStringSlice("tagIds"); len(tags) != 1 || tags[0] != tag.Id {
		t.Errorf("expected tx1 tagIds [%q], got %v", tag.Id, tags)
	}

	tx2 := txByPlan[plan2.Id]
	if tx2 == nil {
		t.Fatalf("missing transaction for plan2")
	}
	if tx2.GetString("name") != "Gym Membership" {
		t.Errorf("expected tx2 fallback name %q, got %q", "Gym Membership", tx2.GetString("name"))
	}

	// Verify nextDueDate advancement.
	updatedPlan1, err := app.FindRecordById("recurringPlans", plan1.Id)
	if err != nil {
		t.Fatalf("reload plan1: %v", err)
	}
	expectedNext1 := time.Date(2026, 5, 15, 0, 0, 0, 0, time.UTC)
	if !updatedPlan1.GetDateTime("nextDueDate").Time().UTC().Equal(expectedNext1) {
		t.Errorf("plan1 nextDueDate: expected %v, got %v", expectedNext1, updatedPlan1.GetDateTime("nextDueDate").Time().UTC())
	}

	updatedPlan2, err := app.FindRecordById("recurringPlans", plan2.Id)
	if err != nil {
		t.Fatalf("reload plan2: %v", err)
	}
	expectedNext2 := time.Date(2026, 4, 29, 0, 0, 0, 0, time.UTC)
	if !updatedPlan2.GetDateTime("nextDueDate").Time().UTC().Equal(expectedNext2) {
		t.Errorf("plan2 nextDueDate: expected %v, got %v", expectedNext2, updatedPlan2.GetDateTime("nextDueDate").Time().UTC())
	}

	// Running again on the same day should process 0 plans.
	count2, err := hooks.ProcessDueRecurringPlans(app, now)
	if err != nil {
		t.Fatalf("second ProcessDueRecurringPlans failed: %v", err)
	}
	if count2 != 0 {
		t.Fatalf("expected 0 plans on second run, got %d", count2)
	}
}

func TestProcessDueRecurringPlansCountExhausted(t *testing.T) {
	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("create test app: %v", err)
	}
	defer app.Cleanup()

	hooks.NewRecurringHooks().Register(app)
	user, account, category, _, _ := seedRecurringFixtures(t, app)

	due := time.Date(2026, 4, 15, 0, 0, 0, 0, time.UTC)
	plan := newPlanRecord(t, app, user, account, category, "One-off", "FREQ=DAILY;COUNT=1", due, true, true)
	if err := app.Save(plan); err != nil {
		t.Fatalf("save plan: %v", err)
	}

	count, err := hooks.ProcessDueRecurringPlans(app, due)
	if err != nil {
		t.Fatalf("ProcessDueRecurringPlans failed: %v", err)
	}
	if count != 1 {
		t.Fatalf("expected 1 plan processed, got %d", count)
	}

	reloaded, err := app.FindRecordById("recurringPlans", plan.Id)
	if err != nil {
		t.Fatalf("reload plan: %v", err)
	}
	if reloaded.GetBool("enabled") {
		t.Error("expected exhausted COUNT=1 plan to be disabled")
	}
}
