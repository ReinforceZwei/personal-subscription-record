package routes_test

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tests"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"

	_ "github.com/ReinforceZwei/personal-subscription-record/server/migrations"
	"github.com/ReinforceZwei/personal-subscription-record/server/routes"
)

type recurringTestEnv struct {
	app           *tests.TestApp
	user1         *core.Record
	user2         *core.Record
	token1        string
	token2        string
	account1      *core.Record
	category1     *core.Record
	dueReminderID string
	farPlanID     string
	autoPlanID    string
	otherUserPlan string
}

func setupRecurringTestEnv(t testing.TB) *recurringTestEnv {
	t.Helper()

	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("create test app: %v", err)
	}

	usersCol, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatalf("find users: %v", err)
	}
	createUser := func(email string) (*core.Record, string) {
		u := core.NewRecord(usersCol)
		u.Set("email", email)
		u.SetPassword("password123456")
		if err := app.Save(u); err != nil {
			t.Fatalf("save user %s: %v", email, err)
		}
		tok, err := u.NewAuthToken()
		if err != nil {
			t.Fatalf("auth token %s: %v", email, err)
		}
		return u, tok
	}

	user1, token1 := createUser("user1@example.com")
	user2, token2 := createUser("user2@example.com")

	accountsCol, _ := app.FindCollectionByNameOrId("accounts")
	acc1 := core.NewRecord(accountsCol)
	acc1.Set("userId", user1.Id)
	acc1.Set("name", "Bank 1")
	acc1.Set("currency", "USD")
	acc1.Set("enabled", true)
	if err := app.Save(acc1); err != nil {
		t.Fatalf("save acc1: %v", err)
	}

	acc2 := core.NewRecord(accountsCol)
	acc2.Set("userId", user2.Id)
	acc2.Set("name", "Bank 2")
	acc2.Set("currency", "USD")
	acc2.Set("enabled", true)
	if err := app.Save(acc2); err != nil {
		t.Fatalf("save acc2: %v", err)
	}

	catsCol, _ := app.FindCollectionByNameOrId("categories")
	cat1 := core.NewRecord(catsCol)
	cat1.Set("userId", user1.Id)
	cat1.Set("name", "Income")
	cat1.Set("enabled", true)
	if err := app.Save(cat1); err != nil {
		t.Fatalf("save cat1: %v", err)
	}

	cat2 := core.NewRecord(catsCol)
	cat2.Set("userId", user2.Id)
	cat2.Set("name", "Bills")
	cat2.Set("enabled", true)
	if err := app.Save(cat2); err != nil {
		t.Fatalf("save cat2: %v", err)
	}

	plansCol, _ := app.FindCollectionByNameOrId("recurringPlans")
	now := time.Now().UTC()
	todayMidnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)

	savePlan := func(user, acc, cat *core.Record, name string, due time.Time, autoCreate bool, remindBefore int, enabled bool) *core.Record {
		dt, _ := types.ParseDateTime(due)
		p := core.NewRecord(plansCol)
		p.Set("userId", user.Id)
		p.Set("name", name)
		p.Set("transactionName", name+" Tx")
		p.Set("type", "income")
		p.Set("amount", 500000)
		p.Set("currency", "USD")
		p.Set("accountId", acc.Id)
		p.Set("categoryId", cat.Id)
		p.Set("rrule", "FREQ=MONTHLY;BYMONTHDAY=1")
		p.Set("nextDueDate", dt)
		p.Set("autoCreate", autoCreate)
		p.Set("remindBefore", remindBefore)
		p.Set("enabled", enabled)
		if err := app.Save(p); err != nil {
			t.Fatalf("save plan %s: %v", name, err)
		}
		return p
	}

	// Due in 2 days with remindBefore=3 -> SHOULD appear in reminders.
	dueReminder := savePlan(user1, acc1, cat1, "Salary", todayMidnight.AddDate(0, 0, 2), false, 3, true)
	// Due in 10 days with remindBefore=3 -> should NOT appear.
	farPlan := savePlan(user1, acc1, cat1, "Bonus", todayMidnight.AddDate(0, 0, 10), false, 3, true)
	// Due today but autoCreate=true -> should NOT appear in reminders.
	autoPlan := savePlan(user1, acc1, cat1, "AutoPlan", todayMidnight, true, 3, true)
	// Disabled plan due today -> should NOT appear.
	_ = savePlan(user1, acc1, cat1, "DisabledPlan", todayMidnight, false, 3, false)
	// Another user's plan due today -> should NOT appear for user1.
	otherPlan := savePlan(user2, acc2, cat2, "User2Salary", todayMidnight, false, 3, true)

	return &recurringTestEnv{
		app:           app,
		user1:         user1,
		user2:         user2,
		token1:        token1,
		token2:        token2,
		account1:      acc1,
		category1:     cat1,
		dueReminderID: dueReminder.Id,
		farPlanID:     farPlan.Id,
		autoPlanID:    autoPlan.Id,
		otherUserPlan: otherPlan.Id,
	}
}

func TestRecurringRemindersUnauthenticated(t *testing.T) {
	env := setupRecurringTestEnv(t)

	scenario := tests.ApiScenario{
		Name:            "unauthenticated reminders returns 401",
		Method:          http.MethodGet,
		URL:             "/api/recurring/reminders",
		ExpectedStatus:  http.StatusUnauthorized,
		ExpectedContent: []string{`"status":401`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewRecurringRoutes().Register(e)
		},
	}
	scenario.Test(t)
}

func TestRecurringRemindersFiltering(t *testing.T) {
	env := setupRecurringTestEnv(t)

	scenario := tests.ApiScenario{
		Name:   "authenticated user receives only their enabled non-auto plans due within remindBefore",
		Method: http.MethodGet,
		URL:    "/api/recurring/reminders",
		Headers: map[string]string{
			"Authorization": env.token1,
		},
		ExpectedStatus:     http.StatusOK,
		ExpectedContent:    []string{env.dueReminderID, `"Salary"`},
		NotExpectedContent: []string{env.farPlanID, env.autoPlanID, "DisabledPlan", env.otherUserPlan},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewRecurringRoutes().Register(e)
		},
	}
	scenario.Test(t)
}

func TestRecurringConfirmOwnershipForbidden(t *testing.T) {
	env := setupRecurringTestEnv(t)

	scenario := tests.ApiScenario{
		Name:   "confirming another user's plan returns 403",
		Method: http.MethodPost,
		URL:    "/api/recurring/" + env.otherUserPlan + "/confirm",
		Headers: map[string]string{
			"Authorization": env.token1,
		},
		ExpectedStatus:  http.StatusForbidden,
		ExpectedContent: []string{`"status":403`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewRecurringRoutes().Register(e)
		},
	}
	scenario.Test(t)
}

func TestRecurringConfirmWithOverrides(t *testing.T) {
	env := setupRecurringTestEnv(t)

	planBefore, err := env.app.FindRecordById("recurringPlans", env.dueReminderID)
	if err != nil {
		t.Fatalf("find plan before: %v", err)
	}
	dueBefore := planBefore.GetDateTime("nextDueDate").Time().UTC()

	scenario := tests.ApiScenario{
		Name:   "confirming plan with overrides creates transaction and advances nextDueDate",
		Method: http.MethodPost,
		URL:    "/api/recurring/" + env.dueReminderID + "/confirm",
		Headers: map[string]string{
			"Authorization": env.token1,
			"Content-Type":  "application/json",
		},
		Body:            strings.NewReader(`{"amount":525000,"accountAmount":525000,"date":"2026-04-20"}`),
		ExpectedStatus:  http.StatusOK,
		ExpectedContent: []string{`"recurringPlanId":"` + env.dueReminderID + `"`, `"amount":525000`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewRecurringRoutes().Register(e)
		},
		AfterTestFunc: func(t testing.TB, app *tests.TestApp, res *http.Response) {
			var body struct {
				Transaction map[string]any `json:"transaction"`
				Plan        map[string]any `json:"plan"`
			}
			if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
				t.Fatalf("decode response: %v", err)
			}

			txs, err := app.FindRecordsByFilter("transactions", "recurringPlanId = {:pid}", "", 0, 0, map[string]any{"pid": env.dueReminderID})
			if err != nil {
				t.Fatalf("query transactions: %v", err)
			}
			if len(txs) != 1 {
				t.Fatalf("expected 1 transaction, got %d", len(txs))
			}
			tx := txs[0]
			if tx.GetInt("amount") != 525000 {
				t.Errorf("expected overridden amount 525000, got %d", tx.GetInt("amount"))
			}
			if tx.GetInt("accountAmount") != 525000 {
				t.Errorf("expected overridden accountAmount 525000, got %d", tx.GetInt("accountAmount"))
			}
			if tx.GetDateTime("date").Time().UTC().Format("2006-01-02") != "2026-04-20" {
				t.Errorf("expected overridden date 2026-04-20, got %s", tx.GetDateTime("date").Time().UTC().Format("2006-01-02"))
			}

			planAfter, err := app.FindRecordById("recurringPlans", env.dueReminderID)
			if err != nil {
				t.Fatalf("reload plan: %v", err)
			}
			dueAfter := planAfter.GetDateTime("nextDueDate").Time().UTC()
			if !dueAfter.After(dueBefore) {
				t.Errorf("expected nextDueDate to advance past %v, got %v", dueBefore, dueAfter)
			}
		},
	}
	scenario.Test(t)
}
