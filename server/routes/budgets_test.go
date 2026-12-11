package routes_test

import (
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tests"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"

	_ "github.com/ReinforceZwei/personal-subscription-record/server/migrations"
	"github.com/ReinforceZwei/personal-subscription-record/server/routes"
)

type budgetsTestEnv struct {
	app            *tests.TestApp
	user1          *core.Record
	user2          *core.Record
	token1         string
	accUSD         *core.Record
	accTWD         *core.Record
	catDining      *core.Record
	catGrocery     *core.Record
	tagTrip        *core.Record
	payeeRest      *core.Record
	payeeFriend    *core.Record
	budgetAnchored *core.Record
	budgetTrip     *core.Record
	budgetWeekly   *core.Record
	budgetYearly   *core.Record
	otherBudget    *core.Record
}

func setupBudgetsTestEnv(t testing.TB) *budgetsTestEnv {
	t.Helper()

	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("create test app: %v", err)
	}

	usersCol, _ := app.FindCollectionByNameOrId("users")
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

	user1, token1 := createUser("b_user1@example.com")
	user2, _ := createUser("b_user2@example.com")

	accCol, _ := app.FindCollectionByNameOrId("accounts")
	saveAcc := func(user *core.Record, name, currency string) *core.Record {
		a := core.NewRecord(accCol)
		a.Set("userId", user.Id)
		a.Set("name", name)
		a.Set("currency", currency)
		a.Set("enabled", true)
		if err := app.Save(a); err != nil {
			t.Fatalf("save account: %v", err)
		}
		return a
	}
	accUSD := saveAcc(user1, "USD Card", "USD")
	accTWD := saveAcc(user1, "TWD Cash", "TWD")

	catCol, _ := app.FindCollectionByNameOrId("categories")
	saveCat := func(user *core.Record, name string) *core.Record {
		c := core.NewRecord(catCol)
		c.Set("userId", user.Id)
		c.Set("name", name)
		c.Set("enabled", true)
		if err := app.Save(c); err != nil {
			t.Fatalf("save cat: %v", err)
		}
		return c
	}
	catDining := saveCat(user1, "Dining")
	catGrocery := saveCat(user1, "Grocery")

	tagCol, _ := app.FindCollectionByNameOrId("tags")
	tagTrip := core.NewRecord(tagCol)
	tagTrip.Set("userId", user1.Id)
	tagTrip.Set("name", "Trip")
	tagTrip.Set("enabled", true)
	if err := app.Save(tagTrip); err != nil {
		t.Fatalf("save tag: %v", err)
	}

	payeeCol, _ := app.FindCollectionByNameOrId("payees")
	savePayee := func(name string) *core.Record {
		p := core.NewRecord(payeeCol)
		p.Set("userId", user1.Id)
		p.Set("name", name)
		p.Set("enabled", true)
		if err := app.Save(p); err != nil {
			t.Fatalf("save payee: %v", err)
		}
		return p
	}
	payeeRest := savePayee("Bistro")
	payeeFriend := savePayee("Alex")

	budgetsCol, _ := app.FindCollectionByNameOrId("budgets")
	saveBudget := func(user *core.Record, name string, amount int, curr, period, startStr, color string, cats, tags, payees, accs []string, enabled bool) *core.Record {
		p, _ := time.Parse("2006-01-02", startStr)
		dt, _ := types.ParseDateTime(p.UTC())
		b := core.NewRecord(budgetsCol)
		b.Set("userId", user.Id)
		b.Set("name", name)
		b.Set("amount", amount)
		b.Set("currency", curr)
		b.Set("period", period)
		b.Set("startDate", dt)
		if color != "" {
			b.Set("color", color)
		}
		if len(cats) > 0 {
			b.Set("categoryIds", cats)
		}
		if len(tags) > 0 {
			b.Set("tagIds", tags)
		}
		if len(payees) > 0 {
			b.Set("payeeIds", payees)
		}
		if len(accs) > 0 {
			b.Set("accountIds", accs)
		}
		b.Set("enabled", enabled)
		if err := app.Save(b); err != nil {
			t.Fatalf("save budget %s: %v", name, err)
		}
		return b
	}

	// Anchored on 25th: monthly window for asOf=2026-04-20 is 2026-03-25 .. 2026-04-24
	// AND for categories=[Dining, Grocery] (OR within list)
	budgetAnchored := saveBudget(user1, "Food Anchored", 20000, "USD", "monthly", "2026-01-25", "#22c55e",
		[]string{catDining.Id, catGrocery.Id}, nil, nil, nil, true)

	// AND across dimensions: category=Dining AND tag=Trip AND account=accUSD
	budgetTrip := saveBudget(user1, "Trip Dining", 15000, "USD", "monthly", "2026-04-01", "#3b82f6",
		[]string{catDining.Id}, []string{tagTrip.Id}, nil, []string{accUSD.Id}, true)

	// Weekly budget starting 2026-04-06
	budgetWeekly := saveBudget(user1, "Weekly Dining", 10000, "USD", "weekly", "2026-04-06", "",
		[]string{catDining.Id}, nil, nil, nil, true)

	// Yearly budget starting 2025-06-01 (asOf 2026-04-20 -> 2025-06-01 .. 2026-05-31)
	budgetYearly := saveBudget(user1, "Yearly Dining", 100000, "USD", "yearly", "2025-06-01", "",
		[]string{catDining.Id}, nil, nil, nil, true)

	// User2's budget
	otherBudget := saveBudget(user2, "User2 Budget", 10000, "USD", "monthly", "2026-04-01", "",
		nil, nil, nil, nil, true)

	txCol, _ := app.FindCollectionByNameOrId("transactions")
	saveTx := func(acc *core.Record, txType string, amount int, curr string, accAmt int, dateStr string, cat, payee *core.Record, tags []string, transferGrp, txGrp string) {
		p, _ := time.Parse("2006-01-02", dateStr)
		dt, _ := types.ParseDateTime(p.UTC())
		tx := core.NewRecord(txCol)
		tx.Set("userId", user1.Id)
		tx.Set("type", txType)
		tx.Set("amount", amount)
		tx.Set("currency", curr)
		tx.Set("accountId", acc.Id)
		if accAmt > 0 {
			tx.Set("accountAmount", accAmt)
		}
		tx.Set("date", dt)
		if cat != nil {
			tx.Set("categoryId", cat.Id)
		}
		if payee != nil {
			tx.Set("payeeId", payee.Id)
		}
		if len(tags) > 0 {
			tx.Set("tagIds", tags)
		}
		if transferGrp != "" {
			tx.Set("transferGroupId", transferGrp)
		}
		if txGrp != "" {
			tx.Set("transactionGroupId", txGrp)
		}
		if err := app.Save(tx); err != nil {
			t.Fatalf("save tx: %v", err)
		}
	}

	// 1. In anchored window (2026-03-25..2026-04-24):
	// 2026-03-28: Dining $60 (6000) with group g1, friend repays $20 (2000) on 2026-03-30 (no category, payee=Friend!)
	saveTx(accUSD, "expense", 6000, "USD", 0, "2026-03-28", catDining, payeeRest, nil, "", "g1")
	saveTx(accUSD, "income", 2000, "USD", 0, "2026-03-30", nil, payeeFriend, nil, "", "g1")

	// 2. 2026-04-10: Grocery $30 (3000) USD (matches Food Anchored via OR in categoryIds)
	saveTx(accUSD, "expense", 3000, "USD", 0, "2026-04-10", catGrocery, nil, nil, "", "")

	// 3. 2026-04-14: Dining JPY 7500 on USD card -> accountAmount = 5000 USD cents, tagged Trip
	saveTx(accUSD, "expense", 7500, "JPY", 5000, "2026-04-14", catDining, payeeRest, []string{tagTrip.Id}, "", "")

	// 4. 2026-04-15: Dining on TWD account 90000 TWD -> MUST be excluded from USD budgets (Option A)
	saveTx(accTWD, "expense", 90000, "TWD", 0, "2026-04-15", catDining, payeeRest, []string{tagTrip.Id}, "", "")

	// 5. 2026-04-16: Transfer out from USD account for Dining -> MUST be excluded
	saveTx(accUSD, "expense", 8000, "USD", 0, "2026-04-16", catDining, nil, nil, "tr_b1", "")

	// 6. 2026-03-20: Dining $50 BEFORE anchored window (2026-03-25) -> excluded from Food Anchored, included in Yearly
	saveTx(accUSD, "expense", 5000, "USD", 0, "2026-03-20", catDining, nil, nil, "", "")

	return &budgetsTestEnv{
		app:            app,
		user1:          user1,
		user2:          user2,
		token1:         token1,
		accUSD:         accUSD,
		accTWD:         accTWD,
		catDining:      catDining,
		catGrocery:     catGrocery,
		tagTrip:        tagTrip,
		payeeRest:      payeeRest,
		payeeFriend:    payeeFriend,
		budgetAnchored: budgetAnchored,
		budgetTrip:     budgetTrip,
		budgetWeekly:   budgetWeekly,
		budgetYearly:   budgetYearly,
		otherBudget:    otherBudget,
	}
}

func TestBudgetsProgressAuthAndOwnership(t *testing.T) {
	env := setupBudgetsTestEnv(t)

	// Unauthenticated -> 401
	s1 := tests.ApiScenario{
		Name:            "unauthenticated returns 401",
		Method:          http.MethodGet,
		URL:             "/api/budgets/progress",
		ExpectedStatus:  http.StatusUnauthorized,
		ExpectedContent: []string{`"status":401`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewBudgetRoutes().Register(e)
		},
	}
	s1.Test(t)

	// Another user's budgetId -> 403
	env2 := setupBudgetsTestEnv(t)
	s2 := tests.ApiScenario{
		Name:   "other user's budgetId returns 403",
		Method: http.MethodGet,
		URL:    "/api/budgets/progress?budgetId=" + env2.otherBudget.Id,
		Headers: map[string]string{
			"Authorization": env2.token1,
		},
		ExpectedStatus:  http.StatusForbidden,
		ExpectedContent: []string{`"status":403`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env2.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewBudgetRoutes().Register(e)
		},
	}
	s2.Test(t)
}

func TestBudgetsProgressAnchoringNettingOptionAAndDimensions(t *testing.T) {
	env := setupBudgetsTestEnv(t)

	scenario := tests.ApiScenario{
		Name:   "progress computes anchored windows, nets reimbursements, enforces Option A, and applies dimensions",
		Method: http.MethodGet,
		URL:    "/api/budgets/progress?asOf=2026-04-20",
		Headers: map[string]string{
			"Authorization": env.token1,
		},
		ExpectedStatus:  http.StatusOK,
		ExpectedContent: []string{`"asOf":"2026-04-20"`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewBudgetRoutes().Register(e)
		},
		AfterTestFunc: func(t testing.TB, app *tests.TestApp, res *http.Response) {
			var body struct {
				AsOf  string `json:"asOf"`
				Items []struct {
					BudgetID    string  `json:"budgetId"`
					Name        string  `json:"name"`
					Color       string  `json:"color"`
					WindowStart string  `json:"windowStart"`
					WindowEnd   string  `json:"windowEnd"`
					Spent       int     `json:"spent"`
					Remaining   int     `json:"remaining"`
					Percent     float64 `json:"percent"`
				} `json:"items"`
			}
			if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
				t.Fatalf("decode: %v", err)
			}
			if body.AsOf != "2026-04-20" {
				t.Errorf("expected asOf 2026-04-20, got %s", body.AsOf)
			}
			if len(body.Items) != 4 {
				t.Fatalf("expected 4 enabled budgets, got %d", len(body.Items))
			}

			byID := make(map[string]struct {
				Color       string
				WindowStart string
				WindowEnd   string
				Spent       int
				Remaining   int
				Percent     float64
			})
			for _, it := range body.Items {
				byID[it.BudgetID] = struct {
					Color       string
					WindowStart string
					WindowEnd   string
					Spent       int
					Remaining   int
					Percent     float64
				}{it.Color, it.WindowStart, it.WindowEnd, it.Spent, it.Remaining, it.Percent}
			}

			// 1. Food Anchored (2026-03-25..2026-04-24):
			//    (6000 - 2000) + 3000 + 5000 = 12000; TWD, transfer, and 03-20 excluded.
			fa := byID[env.budgetAnchored.Id]
			if fa.Color != "#22c55e" {
				t.Errorf("Food Anchored color expected #22c55e, got %q", fa.Color)
			}
			if fa.WindowStart != "2026-03-25" || fa.WindowEnd != "2026-04-24" {
				t.Errorf("Food Anchored window mismatch: %s..%s", fa.WindowStart, fa.WindowEnd)
			}
			if fa.Spent != 12000 || fa.Remaining != 8000 || fa.Percent != 60 {
				t.Errorf("Food Anchored totals mismatch: %+v", fa)
			}

			// 2. Trip Dining (2026-04-01..2026-04-30):
			//    Only Dining + Trip + USD account -> 5000 (JPY converted). Tagless Dining excluded!
			td := byID[env.budgetTrip.Id]
			if td.WindowStart != "2026-04-01" || td.WindowEnd != "2026-04-30" {
				t.Errorf("Trip Dining window mismatch: %s..%s", td.WindowStart, td.WindowEnd)
			}
			if td.Spent != 5000 {
				t.Errorf("Trip Dining spent expected 5000, got %d", td.Spent)
			}

			// 3. Weekly Dining (start 2026-04-06, asOf 2026-04-20 -> 2026-04-20..2026-04-26):
			//    No transactions on 2026-04-20..2026-04-26 -> spent 0
			wd := byID[env.budgetWeekly.Id]
			if wd.WindowStart != "2026-04-20" || wd.WindowEnd != "2026-04-26" {
				t.Errorf("Weekly Dining window mismatch: %s..%s", wd.WindowStart, wd.WindowEnd)
			}
			if wd.Spent != 0 {
				t.Errorf("Weekly Dining spent expected 0, got %d", wd.Spent)
			}

			// 4. Yearly Dining (start 2025-06-01, asOf 2026-04-20 -> 2025-06-01..2026-05-31):
			//    (6000 - 2000) + 5000 (04-14) + 5000 (03-20) = 14000
			yd := byID[env.budgetYearly.Id]
			if yd.WindowStart != "2025-06-01" || yd.WindowEnd != "2026-05-31" {
				t.Errorf("Yearly Dining window mismatch: %s..%s", yd.WindowStart, yd.WindowEnd)
			}
			if yd.Spent != 14000 {
				t.Errorf("Yearly Dining spent expected 14000, got %d", yd.Spent)
			}
		},
	}
	scenario.Test(t)
}
