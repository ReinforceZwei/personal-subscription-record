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

type payeesTestEnv struct {
	app           *tests.TestApp
	user1         *core.Record
	user2         *core.Record
	token1        string
	catFood       *core.Record
	catTransit    *core.Record
	catEmpty      *core.Record
	payeeCafe     *core.Record
	payeeRamen    *core.Record
	payeeMetro    *core.Record
	payeeUnusedA  *core.Record
	payeeUnusedB  *core.Record
	payeeDisabled *core.Record
	payeeOther    *core.Record
}

func setupPayeesTestEnv(t testing.TB) *payeesTestEnv {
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

	user1, token1 := createUser("p_user1@example.com")
	user2, _ := createUser("p_user2@example.com")

	accCol, _ := app.FindCollectionByNameOrId("accounts")
	saveAcc := func(user *core.Record, name string) *core.Record {
		a := core.NewRecord(accCol)
		a.Set("userId", user.Id)
		a.Set("name", name)
		a.Set("currency", "USD")
		a.Set("enabled", true)
		if err := app.Save(a); err != nil {
			t.Fatalf("save account: %v", err)
		}
		return a
	}
	acc1 := saveAcc(user1, "Cash")
	acc2 := saveAcc(user2, "Cash")

	catCol, _ := app.FindCollectionByNameOrId("categories")
	saveCat := func(user *core.Record, name string) *core.Record {
		c := core.NewRecord(catCol)
		c.Set("userId", user.Id)
		c.Set("name", name)
		c.Set("enabled", true)
		if err := app.Save(c); err != nil {
			t.Fatalf("save category: %v", err)
		}
		return c
	}
	catFood := saveCat(user1, "Food")
	catTransit := saveCat(user1, "Transit")
	catEmpty := saveCat(user1, "Empty")
	catOther := saveCat(user2, "OtherFood")

	payeeCol, _ := app.FindCollectionByNameOrId("payees")
	savePayee := func(user *core.Record, name, desc string, enabled bool) *core.Record {
		p := core.NewRecord(payeeCol)
		p.Set("userId", user.Id)
		p.Set("name", name)
		p.Set("description", desc)
		p.Set("enabled", enabled)
		if err := app.Save(p); err != nil {
			t.Fatalf("save payee %s: %v", name, err)
		}
		return p
	}
	payeeCafe := savePayee(user1, "Cafe", "Coffee place", true)
	payeeRamen := savePayee(user1, "Ramen", "Noodles", true)
	payeeMetro := savePayee(user1, "Metro", "Subway", true)
	payeeUnusedA := savePayee(user1, "Alpha", "Unused A", true)
	payeeUnusedB := savePayee(user1, "Beta", "Unused B", true)
	payeeDisabled := savePayee(user1, "DisabledShop", "Closed", false)
	payeeOther := savePayee(user2, "User2Payee", "Other user", true)

	txCol, _ := app.FindCollectionByNameOrId("transactions")
	saveTx := func(user, acc, cat, payee *core.Record, dateStr string) {
		p, _ := time.Parse("2006-01-02", dateStr)
		dt, _ := types.ParseDateTime(p.UTC())
		tx := core.NewRecord(txCol)
		tx.Set("userId", user.Id)
		tx.Set("type", "expense")
		tx.Set("amount", 1000)
		tx.Set("currency", "USD")
		tx.Set("accountId", acc.Id)
		tx.Set("date", dt)
		if cat != nil {
			tx.Set("categoryId", cat.Id)
		}
		if payee != nil {
			tx.Set("payeeId", payee.Id)
		}
		if err := app.Save(tx); err != nil {
			t.Fatalf("save tx: %v", err)
		}
	}

	// Food transactions:
	// - Ramen: 2 times, lastUsed 2026-04-12
	// - Cafe:  2 times, lastUsed 2026-04-10 (tie on count, older lastUsed than Ramen in Food)
	// - DisabledShop: 3 times in Food (must be excluded because disabled)
	saveTx(user1, acc1, catFood, payeeCafe, "2026-04-01")
	saveTx(user1, acc1, catFood, payeeCafe, "2026-04-10")
	saveTx(user1, acc1, catFood, payeeRamen, "2026-04-05")
	saveTx(user1, acc1, catFood, payeeRamen, "2026-04-12")
	saveTx(user1, acc1, catFood, payeeDisabled, "2026-04-15")
	saveTx(user1, acc1, catFood, payeeDisabled, "2026-04-16")
	saveTx(user1, acc1, catFood, payeeDisabled, "2026-04-17")

	// Transit transactions:
	// - Metro: 1 time, lastUsed 2026-04-14
	// - Cafe:  1 time, lastUsed 2026-04-18 (global Cafe count = 3, lastUsed = 2026-04-18)
	saveTx(user1, acc1, catTransit, payeeMetro, "2026-04-14")
	saveTx(user1, acc1, catTransit, payeeCafe, "2026-04-18")

	// User2 transaction (must never leak to user1)
	saveTx(user2, acc2, catOther, payeeOther, "2026-04-20")

	return &payeesTestEnv{
		app:           app,
		user1:         user1,
		user2:         user2,
		token1:        token1,
		catFood:       catFood,
		catTransit:    catTransit,
		catEmpty:      catEmpty,
		payeeCafe:     payeeCafe,
		payeeRamen:    payeeRamen,
		payeeMetro:    payeeMetro,
		payeeUnusedA:  payeeUnusedA,
		payeeUnusedB:  payeeUnusedB,
		payeeDisabled: payeeDisabled,
		payeeOther:    payeeOther,
	}
}

type payeeSuggestionsResp struct {
	Items []struct {
		ID          string `json:"id"`
		Name        string `json:"name"`
		Description string `json:"description"`
		Count       int    `json:"count"`
		LastUsed    string `json:"lastUsed"`
	} `json:"items"`
}

func TestPayeesSuggestionsAuth(t *testing.T) {
	env := setupPayeesTestEnv(t)

	s := tests.ApiScenario{
		Name:            "unauthenticated returns 401",
		Method:          http.MethodGet,
		URL:             "/api/payees/suggestions",
		ExpectedStatus:  http.StatusUnauthorized,
		ExpectedContent: []string{`"status":401`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewPayeeRoutes().Register(e)
		},
	}
	s.Test(t)
}

func TestPayeesSuggestionsGlobal(t *testing.T) {
	env := setupPayeesTestEnv(t)

	s := tests.ApiScenario{
		Name:   "empty categoryId returns all enabled payees ordered by global count DESC, lastUsed DESC, name ASC",
		Method: http.MethodGet,
		URL:    "/api/payees/suggestions",
		Headers: map[string]string{
			"Authorization": env.token1,
		},
		ExpectedStatus:  http.StatusOK,
		ExpectedContent: []string{`"items":[`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewPayeeRoutes().Register(e)
		},
		AfterTestFunc: func(t testing.TB, app *tests.TestApp, res *http.Response) {
			var body payeeSuggestionsResp
			if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
				t.Fatalf("decode: %v", err)
			}
			// Enabled user1 payees: Cafe(3), Ramen(2), Metro(1), Alpha(0), Beta(0) -> 5 items
			if len(body.Items) != 5 {
				t.Fatalf("expected 5 enabled payees, got %d: %+v", len(body.Items), body.Items)
			}
			expectedOrder := []struct {
				id    string
				name  string
				desc  string
				count int
			}{
				{env.payeeCafe.Id, "Cafe", "Coffee place", 3},
				{env.payeeRamen.Id, "Ramen", "Noodles", 2},
				{env.payeeMetro.Id, "Metro", "Subway", 1},
				{env.payeeUnusedA.Id, "Alpha", "Unused A", 0},
				{env.payeeUnusedB.Id, "Beta", "Unused B", 0},
			}
			for i, exp := range expectedOrder {
				got := body.Items[i]
				if got.ID != exp.id || got.Name != exp.name || got.Description != exp.desc || got.Count != exp.count {
					t.Errorf("item[%d]: expected (%s, %s, %s, %d), got (%s, %s, %s, %d)",
						i, exp.id, exp.name, exp.desc, exp.count, got.ID, got.Name, got.Description, got.Count)
				}
				if exp.count == 0 && got.LastUsed != "" {
					t.Errorf("item[%d] unused expected empty lastUsed, got %q", i, got.LastUsed)
				}
				if exp.count > 0 && got.LastUsed == "" {
					t.Errorf("item[%d] used expected non-empty lastUsed", i)
				}
			}
		},
	}
	s.Test(t)
}

func TestPayeesSuggestionsByCategory(t *testing.T) {
	env := setupPayeesTestEnv(t)

	// Food: Ramen (count=2, lastUsed=2026-04-12) before Cafe (count=2, lastUsed=2026-04-10); DisabledShop excluded
	sFood := tests.ApiScenario{
		Name:   "categoryId filters to enabled payees used in that category ordered by count DESC, lastUsed DESC, name ASC",
		Method: http.MethodGet,
		URL:    "/api/payees/suggestions?categoryId=" + env.catFood.Id,
		Headers: map[string]string{
			"Authorization": env.token1,
		},
		ExpectedStatus:  http.StatusOK,
		ExpectedContent: []string{`"items":[`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewPayeeRoutes().Register(e)
		},
		AfterTestFunc: func(t testing.TB, app *tests.TestApp, res *http.Response) {
			var body payeeSuggestionsResp
			if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
				t.Fatalf("decode: %v", err)
			}
			if len(body.Items) != 2 {
				t.Fatalf("expected 2 payees for Food, got %d: %+v", len(body.Items), body.Items)
			}
			if body.Items[0].ID != env.payeeRamen.Id || body.Items[0].Count != 2 {
				t.Errorf("expected Ramen first with count=2, got %+v", body.Items[0])
			}
			if body.Items[1].ID != env.payeeCafe.Id || body.Items[1].Count != 2 {
				t.Errorf("expected Cafe second with count=2, got %+v", body.Items[1])
			}
		},
	}
	sFood.Test(t)

	// Empty category: returns empty items array []
	env2 := setupPayeesTestEnv(t)
	sEmpty := tests.ApiScenario{
		Name:   "unused categoryId returns empty items slice",
		Method: http.MethodGet,
		URL:    "/api/payees/suggestions?categoryId=" + env2.catEmpty.Id,
		Headers: map[string]string{
			"Authorization": env2.token1,
		},
		ExpectedStatus:  http.StatusOK,
		ExpectedContent: []string{`"items":[]`},
		TestAppFactory: func(t testing.TB) *tests.TestApp {
			return env2.app
		},
		BeforeTestFunc: func(t testing.TB, app *tests.TestApp, e *core.ServeEvent) {
			routes.NewPayeeRoutes().Register(e)
		},
	}
	sEmpty.Test(t)
}
