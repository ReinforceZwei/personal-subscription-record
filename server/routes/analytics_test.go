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

type analyticsTestEnv struct {
	app     *tests.TestApp
	user1   *core.Record
	user2   *core.Record
	token1  string
	accUSD  *core.Record
	accTWD  *core.Record
	catFood *core.Record
	catSal  *core.Record
	tagTrip *core.Record
	payeeA  *core.Record
	payeeB  *core.Record
}

func setupAnalyticsTestEnv(t testing.TB) *analyticsTestEnv {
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

	user1, token1 := createUser("a_user1@example.com")
	user2, _ := createUser("a_user2@example.com")

	accCol, _ := app.FindCollectionByNameOrId("accounts")
	saveAcc := func(user *core.Record, name, currency string) *core.Record {
		a := core.NewRecord(accCol)
		a.Set("userId", user.Id)
		a.Set("name", name)
		a.Set("currency", currency)
		a.Set("enabled", true)
		if err := app.Save(a); err != nil {
			t.Fatalf("save account %s: %v", name, err)
		}
		return a
	}

	accUSD := saveAcc(user1, "USD Bank", "USD")
	accTWD := saveAcc(user1, "TWD Bank", "TWD")
	accUser2 := saveAcc(user2, "User2 Bank", "USD")

	catCol, _ := app.FindCollectionByNameOrId("categories")
	saveCat := func(user *core.Record, name, color, icon string) *core.Record {
		c := core.NewRecord(catCol)
		c.Set("userId", user.Id)
		c.Set("name", name)
		c.Set("color", color)
		c.Set("icon", icon)
		c.Set("enabled", true)
		if err := app.Save(c); err != nil {
			t.Fatalf("save category %s: %v", name, err)
		}
		return c
	}
	catFood := saveCat(user1, "Food", "#ff5500", "utensils")
	catSal := saveCat(user1, "Salary", "#00aa55", "wallet")

	tagCol, _ := app.FindCollectionByNameOrId("tags")
	tagTrip := core.NewRecord(tagCol)
	tagTrip.Set("userId", user1.Id)
	tagTrip.Set("name", "Japan 2026")
	tagTrip.Set("enabled", true)
	if err := app.Save(tagTrip); err != nil {
		t.Fatalf("save tag: %v", err)
	}

	payeeCol, _ := app.FindCollectionByNameOrId("payees")
	savePayee := func(user *core.Record, name string) *core.Record {
		p := core.NewRecord(payeeCol)
		p.Set("userId", user.Id)
		p.Set("name", name)
		p.Set("enabled", true)
		if err := app.Save(p); err != nil {
			t.Fatalf("save payee %s: %v", name, err)
		}
		return p
	}
	payeeA := savePayee(user1, "Ramen Shop")
	payeeB := savePayee(user1, "Employer")

	txCol, _ := app.FindCollectionByNameOrId("transactions")
	saveTx := func(user, acc *core.Record, txType string, amount int, curr string, accAmt int, dateStr string, cat, payee *core.Record, tags []string, transferGrp string) {
		t.Helper()
		parsed, err := time.Parse("2006-01-02", dateStr)
		if err != nil {
			t.Fatalf("parse date %s: %v", dateStr, err)
		}
		dt, _ := types.ParseDateTime(parsed.UTC())
		tx := core.NewRecord(txCol)
		tx.Set("userId", user.Id)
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
		if err := app.Save(tx); err != nil {
			t.Fatalf("save tx: %v", err)
		}
	}

	// March 2026: USD income 500000
	saveTx(user1, accUSD, "income", 500000, "USD", 0, "2026-03-15", catSal, payeeB, nil, "")
	// April 2026: USD expense 2000 (same currency)
	saveTx(user1, accUSD, "expense", 2000, "USD", 0, "2026-04-05", catFood, payeeA, []string{tagTrip.Id}, "")
	// April 2026: JPY spend 15000 on USD account with accountAmount = 10000 USD cents
	saveTx(user1, accUSD, "expense", 15000, "JPY", 10000, "2026-04-10", catFood, payeeA, []string{tagTrip.Id}, "")
	// April 2026: TWD expense 30000
	saveTx(user1, accTWD, "expense", 30000, "TWD", 0, "2026-04-12", catFood, payeeA, nil, "")
	// April 2026: Transfer pair (MUST be excluded)
	saveTx(user1, accUSD, "expense", 50000, "USD", 0, "2026-04-15", nil, nil, nil, "tr_1")
	saveTx(user1, accTWD, "income", 1500000, "TWD", 0, "2026-04-15", nil, nil, nil, "tr_1")
	// User2's transaction (MUST NOT leak)
	saveTx(user2, accUser2, "expense", 999999, "USD", 0, "2026-04-10", nil, nil, nil, "")

	return &analyticsTestEnv{
		app:     app,
		user1:   user1,
		user2:   user2,
		token1:  token1,
		accUSD:  accUSD,
		accTWD:  accTWD,
		catFood: catFood,
		catSal:  catSal,
		tagTrip: tagTrip,
		payeeA:  payeeA,
		payeeB:  payeeB,
	}
}

func TestAnalyticsAuthRequired(t *testing.T) {
	for _, path := range []string{
		"/api/analytics/summary",
		"/api/analytics/by-month",
		"/api/analytics/by-category",
	} {
		env := setupAnalyticsTestEnv(t)
		scenario := tests.ApiScenario{
			Name:            "unauthenticated " + path + " returns 401",
			Method:          http.MethodGet,
			URL:             path,
			ExpectedStatus:  http.StatusUnauthorized,
			ExpectedContent: []string{`"status":401`},
			TestAppFactory: func(t testing.TB) *tests.TestApp {
				return env.app
			},
			BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
				routes.NewAnalyticsRoutes().Register(e)
			},
		}
		scenario.Test(t)
	}
}

func TestAnalyticsSummaryExcludesTransfersAndUsesAccountAmount(t *testing.T) {
	env := setupAnalyticsTestEnv(t)

	scenario := tests.ApiScenario{
		Name:   "summary excludes transfers, uses accountAmount, groups by account currency",
		Method: http.MethodGet,
		URL:    "/api/analytics/summary?from=2026-03-01&to=2026-04-30",
		Headers: map[string]string{
			"Authorization": env.token1,
		},
		ExpectedStatus:  http.StatusOK,
		ExpectedContent: []string{`"currency":"USD"`, `"currency":"TWD"`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewAnalyticsRoutes().Register(e)
		},
		AfterTestFunc: func(t testing.TB, app *tests.TestApp, res *http.Response) {
			var body struct {
				ByCurrency []struct {
					Currency string `json:"currency"`
					Income   int    `json:"income"`
					Expense  int    `json:"expense"`
					Net      int    `json:"net"`
					Count    int    `json:"count"`
				} `json:"byCurrency"`
			}
			if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
				t.Fatalf("decode: %v", err)
			}
			if len(body.ByCurrency) != 2 {
				t.Fatalf("expected 2 currencies, got %d: %+v", len(body.ByCurrency), body.ByCurrency)
			}
			// Sorted alphabetically: TWD, USD
			twd := body.ByCurrency[0]
			if twd.Currency != "TWD" || twd.Income != 0 || twd.Expense != 30000 || twd.Net != -30000 || twd.Count != 1 {
				t.Errorf("unexpected TWD totals: %+v", twd)
			}
			usd := body.ByCurrency[1]
			// USD income=500000, expense=2000+10000=12000, net=488000, count=3
			if usd.Currency != "USD" || usd.Income != 500000 || usd.Expense != 12000 || usd.Net != 488000 || usd.Count != 3 {
				t.Errorf("unexpected USD totals: %+v", usd)
			}
		},
	}
	scenario.Test(t)
}

func TestAnalyticsFiltersAndByMonthAndByCategory(t *testing.T) {
	env := setupAnalyticsTestEnv(t)

	// 1. Test /by-month with tagId filter
	scenarioMonth := tests.ApiScenario{
		Name:   "by-month with tagId filter",
		Method: http.MethodGet,
		URL:    "/api/analytics/by-month?from=2026-03-01&to=2026-04-30&tagId=" + env.tagTrip.Id,
		Headers: map[string]string{
			"Authorization": env.token1,
		},
		ExpectedStatus:  http.StatusOK,
		ExpectedContent: []string{`"month":"2026-04"`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewAnalyticsRoutes().Register(e)
		},
		AfterTestFunc: func(t testing.TB, app *tests.TestApp, res *http.Response) {
			var body struct {
				Items []struct {
					Month    string `json:"month"`
					Currency string `json:"currency"`
					Expense  int    `json:"expense"`
					Count    int    `json:"count"`
				} `json:"items"`
			}
			if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
				t.Fatalf("decode: %v", err)
			}
			if len(body.Items) != 1 {
				t.Fatalf("expected 1 month item, got %d: %+v", len(body.Items), body.Items)
			}
			if body.Items[0].Month != "2026-04" || body.Items[0].Currency != "USD" || body.Items[0].Expense != 12000 || body.Items[0].Count != 2 {
				t.Errorf("unexpected month item: %+v", body.Items[0])
			}
		},
	}
	scenarioMonth.Test(t)

	// 2. Test /by-category with currency filter
	env2 := setupAnalyticsTestEnv(t)
	scenarioCat := tests.ApiScenario{
		Name:   "by-category with currency=USD",
		Method: http.MethodGet,
		URL:    "/api/analytics/by-category?from=2026-03-01&to=2026-04-30&currency=USD",
		Headers: map[string]string{
			"Authorization": env2.token1,
		},
		ExpectedStatus:  http.StatusOK,
		ExpectedContent: []string{`"categoryName":"Food"`, `"categoryName":"Salary"`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env2.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewAnalyticsRoutes().Register(e)
		},
		AfterTestFunc: func(t testing.TB, app *tests.TestApp, res *http.Response) {
			var body struct {
				Items []struct {
					CategoryID   string `json:"categoryId"`
					CategoryName string `json:"categoryName"`
					Currency     string `json:"currency"`
					Income       int    `json:"income"`
					Expense      int    `json:"expense"`
				} `json:"items"`
			}
			if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
				t.Fatalf("decode: %v", err)
			}
			if len(body.Items) != 2 {
				t.Fatalf("expected 2 category items, got %d: %+v", len(body.Items), body.Items)
			}
			// Sorted by expense desc: Food (12000) first, Salary (0) second
			if body.Items[0].CategoryID != env2.catFood.Id || body.Items[0].Expense != 12000 {
				t.Errorf("unexpected first category: %+v", body.Items[0])
			}
			if body.Items[1].CategoryID != env2.catSal.Id || body.Items[1].Income != 500000 {
				t.Errorf("unexpected second category: %+v", body.Items[1])
			}
		},
	}
	scenarioCat.Test(t)
}
