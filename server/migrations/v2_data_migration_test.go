package migrations

import (
	"reflect"
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tests"
)

func TestV2DataMigrationFreshDB(t *testing.T) {
	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("failed to create test app: %v", err)
	}
	defer app.Cleanup()

	for _, v1Name := range []string{
		"v1_userSettings",
		"v1_paymentMethods",
		"v1_spentTypes",
		"v1_spentRecords",
		"v1_spentPresets",
		"v1_subscriptionPlans",
	} {
		if _, err := app.FindCollectionByNameOrId(v1Name); err == nil {
			t.Fatalf("expected %q not to exist on fresh DB", v1Name)
		}
	}

	if err := migrateV1ToV2(app); err != nil {
		t.Fatalf("migrateV1ToV2 on fresh DB returned error: %v", err)
	}

	for _, v2Name := range []string{
		"userSettings",
		"accounts",
		"categories",
		"budgets",
		"payees",
		"transactions",
		"templates",
		"recurringPlans",
	} {
		count, err := app.CountRecords(v2Name)
		if err != nil {
			t.Fatalf("CountRecords(%q) failed: %v", v2Name, err)
		}
		if count != 0 {
			t.Errorf("expected 0 records in %q on fresh DB, got %d", v2Name, count)
		}
	}
}

func TestV2DataMigrationSeeded(t *testing.T) {
	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("failed to create test app: %v", err)
	}
	defer app.Cleanup()

	usersCol, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatalf("users collection not found: %v", err)
	}

	// Create users
	u1 := core.NewRecord(usersCol)
	u1.Set("email", "user1@example.com")
	u1.Set("username", "user1")
	u1.SetPassword("password123")
	if err := app.Save(u1); err != nil {
		t.Fatalf("failed to save u1: %v", err)
	}

	u2 := core.NewRecord(usersCol)
	u2.Set("email", "user2@example.com")
	u2.Set("username", "user2")
	u2.SetPassword("password123")
	if err := app.Save(u2); err != nil {
		t.Fatalf("failed to save u2: %v", err)
	}

	// Create v1_* collections
	v1UserSettings := core.NewBaseCollection("v1_userSettings")
	v1UserSettings.Fields.Add(
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1, Required: true},
		&core.TextField{Name: "default_page"},
		&core.TextField{Name: "color_mode"},
		&core.NumberField{Name: "budget_per_month"},
		&core.JSONField{Name: "fav_currency"},
	)
	if err := app.Save(v1UserSettings); err != nil {
		t.Fatalf("failed to create v1_userSettings: %v", err)
	}

	v1PaymentMethods := core.NewBaseCollection("v1_paymentMethods")
	v1PaymentMethods.Fields.Add(
		&core.TextField{Name: "name", Required: true},
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1, Required: true},
		&core.TextField{Name: "color"},
		&core.TextField{Name: "icon"},
		&core.BoolField{Name: "enabled"},
		&core.NumberField{Name: "weight"},
	)
	if err := app.Save(v1PaymentMethods); err != nil {
		t.Fatalf("failed to create v1_paymentMethods: %v", err)
	}

	v1SpentTypes := core.NewBaseCollection("v1_spentTypes")
	v1SpentTypes.Fields.Add(
		&core.TextField{Name: "name", Required: true},
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1},
		&core.TextField{Name: "color"},
		&core.TextField{Name: "icon"},
		&core.BoolField{Name: "enabled"},
		&core.NumberField{Name: "weight"},
		&core.NumberField{Name: "budget_per_month"},
		&core.RelationField{Name: "default_payment", CollectionId: v1PaymentMethods.Id, MaxSelect: 1},
	)
	if err := app.Save(v1SpentTypes); err != nil {
		t.Fatalf("failed to create v1_spentTypes: %v", err)
	}

	v1SpentRecords := core.NewBaseCollection("v1_spentRecords")
	v1SpentRecords.Fields.Add(
		&core.TextField{Name: "name", Required: true},
		&core.TextField{Name: "description"},
		&core.NumberField{Name: "price"},
		&core.RelationField{Name: "type", CollectionId: v1SpentTypes.Id, MaxSelect: 1, Required: true},
		&core.RelationField{Name: "payment", CollectionId: v1PaymentMethods.Id, MaxSelect: 1, Required: true},
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1, Required: true},
		&core.AutodateField{Name: "created", OnCreate: true},
		&core.AutodateField{Name: "updated", OnCreate: true, OnUpdate: true},
	)
	if err := app.Save(v1SpentRecords); err != nil {
		t.Fatalf("failed to create v1_spentRecords: %v", err)
	}

	v1SpentPresets := core.NewBaseCollection("v1_spentPresets")
	v1SpentPresets.Fields.Add(
		&core.TextField{Name: "name"},
		&core.TextField{Name: "description"},
		&core.NumberField{Name: "price"},
		&core.RelationField{Name: "payment", CollectionId: v1PaymentMethods.Id, MaxSelect: 1},
		&core.RelationField{Name: "type", CollectionId: v1SpentTypes.Id, MaxSelect: 1},
		&core.NumberField{Name: "weight"},
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1},
	)
	if err := app.Save(v1SpentPresets); err != nil {
		t.Fatalf("failed to create v1_spentPresets: %v", err)
	}

	v1SubPlans := core.NewBaseCollection("v1_subscriptionPlans")
	v1SubPlans.Fields.Add(
		&core.TextField{Name: "name", Required: true},
		&core.TextField{Name: "description"},
		&core.NumberField{Name: "price"},
		&core.NumberField{Name: "renew_period_month"},
		&core.BoolField{Name: "active"},
		&core.DateField{Name: "start_date"},
		&core.DateField{Name: "end_date"},
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1},
		&core.RelationField{Name: "payment", CollectionId: v1PaymentMethods.Id, MaxSelect: 1},
	)
	if err := app.Save(v1SubPlans); err != nil {
		t.Fatalf("failed to create v1_subscriptionPlans: %v", err)
	}

	// Seed v1 data
	us1 := core.NewRecord(v1UserSettings)
	us1.Set("owned_by", u1.Id)
	us1.Set("color_mode", "dark")
	us1.Set("budget_per_month", 2000.0)
	us1.Set("fav_currency", `"USD"`)
	if err := app.Save(us1); err != nil {
		t.Fatalf("failed to save us1: %v", err)
	}

	us2 := core.NewRecord(v1UserSettings)
	us2.Set("owned_by", u2.Id)
	us2.Set("color_mode", "")
	us2.Set("fav_currency", map[string]any{"code": "JPY"})
	if err := app.Save(us2); err != nil {
		t.Fatalf("failed to save us2: %v", err)
	}

	pm1 := core.NewRecord(v1PaymentMethods)
	pm1.Id = "pm1000000000001"
	pm1.Set("owned_by", u1.Id)
	pm1.Set("name", "Credit Card")
	pm1.Set("color", "#ff0000")
	pm1.Set("icon", "credit-card")
	pm1.Set("enabled", true)
	if err := app.Save(pm1); err != nil {
		t.Fatalf("failed to save pm1: %v", err)
	}

	pm2 := core.NewRecord(v1PaymentMethods)
	pm2.Id = "pm2000000000002"
	pm2.Set("owned_by", u2.Id)
	pm2.Set("name", "Cash")
	pm2.Set("enabled", true)
	if err := app.Save(pm2); err != nil {
		t.Fatalf("failed to save pm2: %v", err)
	}

	st1 := core.NewRecord(v1SpentTypes)
	st1.Id = "st1000000000001"
	st1.Set("owned_by", u1.Id)
	st1.Set("name", "Food")
	st1.Set("color", "#00ff00")
	st1.Set("icon", "utensils")
	st1.Set("weight", 1)
	st1.Set("budget_per_month", 300.50)
	st1.Set("enabled", true)
	st1.Set("default_payment", pm1.Id)
	if err := app.Save(st1); err != nil {
		t.Fatalf("failed to save st1: %v", err)
	}

	st2 := core.NewRecord(v1SpentTypes)
	st2.Id = "st2000000000002"
	st2.Set("owned_by", u1.Id)
	st2.Set("name", "Transport")
	st2.Set("weight", 2)
	st2.Set("budget_per_month", 0)
	st2.Set("enabled", false)
	if err := app.Save(st2); err != nil {
		t.Fatalf("failed to save st2: %v", err)
	}

	st3 := core.NewRecord(v1SpentTypes)
	st3.Id = "st3000000000003"
	st3.Set("owned_by", u2.Id)
	st3.Set("name", "Dining")
	st3.Set("weight", 1)
	st3.Set("budget_per_month", 50000)
	st3.Set("enabled", true)
	st3.Set("default_payment", "missing_pm_id")
	if err := app.SaveNoValidate(st3); err != nil {
		t.Fatalf("failed to save st3: %v", err)
	}

	sr1 := core.NewRecord(v1SpentRecords)
	sr1.Id = "sr1000000000001"
	sr1.Set("owned_by", u1.Id)
	sr1.Set("payment", pm1.Id)
	sr1.Set("type", st1.Id)
	sr1.Set("name", "Coffee Shop")
	sr1.Set("description", "Latte")
	sr1.Set("price", 4.50)
	if err := app.Save(sr1); err != nil {
		t.Fatalf("failed to save sr1: %v", err)
	}

	sr2 := core.NewRecord(v1SpentRecords)
	sr2.Id = "sr2000000000002"
	sr2.Set("owned_by", u1.Id)
	sr2.Set("payment", pm1.Id)
	sr2.Set("type", st1.Id)
	sr2.Set("name", "Coffee Shop") // duplicate payee name
	sr2.Set("description", "Beans")
	sr2.Set("price", 12.34)
	if err := app.Save(sr2); err != nil {
		t.Fatalf("failed to save sr2: %v", err)
	}

	sr3 := core.NewRecord(v1SpentRecords)
	sr3.Id = "sr3000000000003"
	sr3.Set("owned_by", u2.Id)
	sr3.Set("payment", pm2.Id)
	sr3.Set("type", st3.Id)
	sr3.Set("name", "Ramen")
	sr3.Set("description", "Lunch")
	sr3.Set("price", 1200)
	if err := app.Save(sr3); err != nil {
		t.Fatalf("failed to save sr3: %v", err)
	}

	sp1 := core.NewRecord(v1SpentPresets)
	sp1.Id = "sp1000000000001"
	sp1.Set("owned_by", u1.Id)
	sp1.Set("payment", pm1.Id)
	sp1.Set("type", st1.Id)
	sp1.Set("name", "Coffee Shop")
	sp1.Set("description", "Morning coffee")
	sp1.Set("price", 4.50)
	sp1.Set("weight", 1)
	if err := app.Save(sp1); err != nil {
		t.Fatalf("failed to save sp1: %v", err)
	}

	pastStart := time.Date(2024, 1, 15, 0, 0, 0, 0, time.UTC)

	sub1 := core.NewRecord(v1SubPlans)
	sub1.Id = "sub100000000001"
	sub1.Set("owned_by", u1.Id)
	sub1.Set("payment", pm1.Id)
	sub1.Set("name", "Netflix")
	sub1.Set("description", "Streaming")
	sub1.Set("price", 15.99)
	sub1.Set("renew_period_month", 1)
	sub1.Set("start_date", pastStart)
	sub1.Set("active", true)
	if err := app.Save(sub1); err != nil {
		t.Fatalf("failed to save sub1: %v", err)
	}

	sub2 := core.NewRecord(v1SubPlans)
	sub2.Id = "sub200000000002"
	sub2.Set("owned_by", u2.Id)
	sub2.Set("payment", pm2.Id)
	sub2.Set("name", "Annual Domain")
	sub2.Set("description", "Domain renewal")
	sub2.Set("price", 2000)
	sub2.Set("renew_period_month", 12)
	sub2.Set("start_date", pastStart)
	sub2.Set("active", false)
	if err := app.Save(sub2); err != nil {
		t.Fatalf("failed to save sub2: %v", err)
	}

	// Run migration
	if err := migrateV1ToV2(app); err != nil {
		t.Fatalf("migrateV1ToV2 failed: %v", err)
	}

	// Verify userSettings
	usRecords, err := app.FindAllRecords("userSettings")
	if err != nil || len(usRecords) != 2 {
		t.Fatalf("expected 2 userSettings, got %d (err=%v)", len(usRecords), err)
	}
	usByUser := map[string]*core.Record{}
	for _, r := range usRecords {
		usByUser[r.GetString("userId")] = r
	}
	if usByUser[u1.Id].GetString("colorMode") != "dark" {
		t.Errorf("u1 colorMode: expected dark, got %q", usByUser[u1.Id].GetString("colorMode"))
	}
	if usByUser[u2.Id].GetString("colorMode") != "light" {
		t.Errorf("u2 colorMode: expected light, got %q", usByUser[u2.Id].GetString("colorMode"))
	}
	var u1Fav, u2Fav []string
	if err := usByUser[u1.Id].UnmarshalJSONField("favCurrencies", &u1Fav); err != nil || !reflect.DeepEqual(u1Fav, []string{"USD"}) {
		t.Errorf("u1 favCurrencies: expected [USD], got %v (err=%v)", u1Fav, err)
	}
	if err := usByUser[u2.Id].UnmarshalJSONField("favCurrencies", &u2Fav); err != nil || !reflect.DeepEqual(u2Fav, []string{"JPY"}) {
		t.Errorf("u2 favCurrencies: expected [JPY], got %v (err=%v)", u2Fav, err)
	}

	// Verify accounts
	acc1, err := app.FindRecordById("accounts", pm1.Id)
	if err != nil {
		t.Fatalf("expected account %s: %v", pm1.Id, err)
	}
	if acc1.GetString("currency") != "USD" || acc1.GetString("name") != "Credit Card" || !acc1.GetBool("enabled") {
		t.Errorf("unexpected acc1: currency=%q name=%q enabled=%v", acc1.GetString("currency"), acc1.GetString("name"), acc1.GetBool("enabled"))
	}
	acc2, err := app.FindRecordById("accounts", pm2.Id)
	if err != nil {
		t.Fatalf("expected account %s: %v", pm2.Id, err)
	}
	if acc2.GetString("currency") != "JPY" {
		t.Errorf("expected acc2 currency JPY, got %q", acc2.GetString("currency"))
	}

	// Verify categories
	cat1, err := app.FindRecordById("categories", st1.Id)
	if err != nil {
		t.Fatalf("expected category %s: %v", st1.Id, err)
	}
	if cat1.GetString("name") != "Food" || cat1.GetInt("weight") != 1 || !cat1.GetBool("enabled") || cat1.GetString("defaultAccountId") != pm1.Id {
		t.Errorf("unexpected cat1: name=%q weight=%d enabled=%v defaultAccountId=%q", cat1.GetString("name"), cat1.GetInt("weight"), cat1.GetBool("enabled"), cat1.GetString("defaultAccountId"))
	}
	cat2, err := app.FindRecordById("categories", st2.Id)
	if err != nil {
		t.Fatalf("expected category %s: %v", st2.Id, err)
	}
	if cat2.GetString("defaultAccountId") != "" {
		t.Errorf("expected empty defaultAccountId for cat2, got %q", cat2.GetString("defaultAccountId"))
	}
	cat3, err := app.FindRecordById("categories", st3.Id)
	if err != nil {
		t.Fatalf("expected category %s: %v", st3.Id, err)
	}
	if cat3.GetString("defaultAccountId") != "" {
		t.Errorf("expected empty defaultAccountId for cat3 with missing account, got %q", cat3.GetString("defaultAccountId"))
	}

	// Verify budgets (1 all-category for u1 + 2 per-category)
	budgets, err := app.FindAllRecords("budgets")
	if err != nil || len(budgets) != 3 {
		t.Fatalf("expected 3 budgets, got %d (err=%v)", len(budgets), err)
	}
	foundU1FoodBudget := false
	foundU2DiningBudget := false
	for _, b := range budgets {
		catIds := b.GetStringSlice("categoryIds")
		if b.GetString("userId") == u1.Id && len(catIds) == 1 && catIds[0] == st1.Id {
			foundU1FoodBudget = true
			if b.GetInt("amount") != 30050 || b.GetString("currency") != "USD" || b.GetString("period") != "monthly" {
				t.Errorf("unexpected u1 Food budget: amount=%d currency=%q period=%q", b.GetInt("amount"), b.GetString("currency"), b.GetString("period"))
			}
		}
		if b.GetString("userId") == u2.Id && len(catIds) == 1 && catIds[0] == st3.Id {
			foundU2DiningBudget = true
			if b.GetInt("amount") != 50000 || b.GetString("currency") != "JPY" {
				t.Errorf("unexpected u2 Dining budget: amount=%d currency=%q", b.GetInt("amount"), b.GetString("currency"))
			}
		}
	}
	if !foundU1FoodBudget || !foundU2DiningBudget {
		t.Errorf("missing expected category budgets: u1=%v u2=%v", foundU1FoodBudget, foundU2DiningBudget)
	}

	// Verify payees deduplication
	payees, err := app.FindAllRecords("payees")
	if err != nil || len(payees) != 2 {
		t.Fatalf("expected 2 deduplicated payees, got %d (err=%v)", len(payees), err)
	}
	var coffeePayeeId, ramenPayeeId string
	for _, p := range payees {
		if p.GetString("userId") == u1.Id && p.GetString("name") == "Coffee Shop" {
			coffeePayeeId = p.Id
		}
		if p.GetString("userId") == u2.Id && p.GetString("name") == "Ramen" {
			ramenPayeeId = p.Id
		}
	}
	if coffeePayeeId == "" || ramenPayeeId == "" {
		t.Fatalf("missing expected payees: coffee=%q ramen=%q", coffeePayeeId, ramenPayeeId)
	}

	// Verify transactions
	tx1, err := app.FindRecordById("transactions", sr1.Id)
	if err != nil {
		t.Fatalf("expected transaction %s: %v", sr1.Id, err)
	}
	if tx1.GetInt("amount") != 450 || tx1.GetString("currency") != "USD" || tx1.GetString("type") != "expense" || tx1.GetString("payeeId") != coffeePayeeId || tx1.GetString("accountId") != pm1.Id || tx1.GetString("categoryId") != st1.Id {
		t.Errorf("unexpected tx1: amount=%d cur=%q type=%q payee=%q acc=%q cat=%q", tx1.GetInt("amount"), tx1.GetString("currency"), tx1.GetString("type"), tx1.GetString("payeeId"), tx1.GetString("accountId"), tx1.GetString("categoryId"))
	}

	tx2, err := app.FindRecordById("transactions", sr2.Id)
	if err != nil {
		t.Fatalf("expected transaction %s: %v", sr2.Id, err)
	}
	if tx2.GetInt("amount") != 1234 || tx2.GetString("payeeId") != coffeePayeeId {
		t.Errorf("unexpected tx2: amount=%d payeeId=%q", tx2.GetInt("amount"), tx2.GetString("payeeId"))
	}

	tx3, err := app.FindRecordById("transactions", sr3.Id)
	if err != nil {
		t.Fatalf("expected transaction %s: %v", sr3.Id, err)
	}
	if tx3.GetInt("amount") != 1200 || tx3.GetString("currency") != "JPY" || tx3.GetString("payeeId") != ramenPayeeId {
		t.Errorf("unexpected tx3: amount=%d cur=%q payeeId=%q", tx3.GetInt("amount"), tx3.GetString("currency"), tx3.GetString("payeeId"))
	}

	// Verify templates
	tpl1, err := app.FindRecordById("templates", sp1.Id)
	if err != nil {
		t.Fatalf("expected template %s: %v", sp1.Id, err)
	}
	if tpl1.GetInt("amount") != 450 || tpl1.GetString("currency") != "USD" || tpl1.GetString("accountId") != pm1.Id || tpl1.GetString("categoryId") != st1.Id || tpl1.GetString("payeeId") != coffeePayeeId || !tpl1.GetBool("enabled") {
		t.Errorf("unexpected tpl1: amount=%d cur=%q acc=%q cat=%q payee=%q enabled=%v", tpl1.GetInt("amount"), tpl1.GetString("currency"), tpl1.GetString("accountId"), tpl1.GetString("categoryId"), tpl1.GetString("payeeId"), tpl1.GetBool("enabled"))
	}

	// Verify recurringPlans
	now := time.Now().UTC()
	todayMidnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)

	rp1, err := app.FindRecordById("recurringPlans", sub1.Id)
	if err != nil {
		t.Fatalf("expected recurringPlan %s: %v", sub1.Id, err)
	}
	if rp1.GetInt("amount") != 1599 || rp1.GetString("currency") != "USD" || rp1.GetString("rrule") != "FREQ=MONTHLY" || rp1.GetString("categoryId") == "" || rp1.GetBool("autoCreate") || !rp1.GetBool("enabled") {
		t.Errorf("unexpected rp1: amount=%d cur=%q rrule=%q cat=%q auto=%v enabled=%v", rp1.GetInt("amount"), rp1.GetString("currency"), rp1.GetString("rrule"), rp1.GetString("categoryId"), rp1.GetBool("autoCreate"), rp1.GetBool("enabled"))
	}
	if rp1.GetDateTime("nextDueDate").Time().Before(todayMidnight) {
		t.Errorf("rp1 nextDueDate %v should be >= today %v", rp1.GetDateTime("nextDueDate"), todayMidnight)
	}

	rp2, err := app.FindRecordById("recurringPlans", sub2.Id)
	if err != nil {
		t.Fatalf("expected recurringPlan %s: %v", sub2.Id, err)
	}
	if rp2.GetInt("amount") != 2000 || rp2.GetString("currency") != "JPY" || rp2.GetString("rrule") != "FREQ=YEARLY" || rp2.GetString("categoryId") != st3.Id || rp2.GetBool("enabled") {
		t.Errorf("unexpected rp2: amount=%d cur=%q rrule=%q cat=%q enabled=%v", rp2.GetInt("amount"), rp2.GetString("currency"), rp2.GetString("rrule"), rp2.GetString("categoryId"), rp2.GetBool("enabled"))
	}
	if rp2.GetDateTime("nextDueDate").Time().Before(todayMidnight) {
		t.Errorf("rp2 nextDueDate %v should be >= today %v", rp2.GetDateTime("nextDueDate"), todayMidnight)
	}

	// Idempotency: running migrateV1ToV2 a second time must be a no-op
	if err := migrateV1ToV2(app); err != nil {
		t.Fatalf("second migrateV1ToV2 call failed: %v", err)
	}
	if count, _ := app.CountRecords("transactions"); count != 3 {
		t.Errorf("expected 3 transactions after idempotent re-run, got %d", count)
	}
	if count, _ := app.CountRecords("payees"); count != 2 {
		t.Errorf("expected 2 payees after idempotent re-run, got %d", count)
	}
}

func TestV2DataMigrationRealDataEdgeCases(t *testing.T) {
	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("failed to create test app: %v", err)
	}
	defer app.Cleanup()

	usersCol, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatalf("users collection not found: %v", err)
	}

	// User A: has an enabled paymentMethod, color_mode="system", empty fav_currency -> "HKD"
	uA := core.NewRecord(usersCol)
	uA.Set("email", "ua@example.com")
	uA.Set("username", "user_a")
	uA.SetPassword("password123")
	if err := app.Save(uA); err != nil {
		t.Fatalf("failed to save uA: %v", err)
	}

	// User B: has NO paymentMethods, no userSettings -> fallback "HKD" and "Default / Legacy" account
	uB := core.NewRecord(usersCol)
	uB.Set("email", "ub@example.com")
	uB.Set("username", "user_b")
	uB.SetPassword("password123")
	if err := app.Save(uB); err != nil {
		t.Fatalf("failed to save uB: %v", err)
	}

	v1UserSettings := core.NewBaseCollection("v1_userSettings")
	v1UserSettings.Fields.Add(
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1, Required: true},
		&core.TextField{Name: "default_page"},
		&core.TextField{Name: "color_mode"},
		&core.NumberField{Name: "budget_per_month"},
		&core.JSONField{Name: "fav_currency"},
	)
	if err := app.Save(v1UserSettings); err != nil {
		t.Fatalf("failed to create v1_userSettings: %v", err)
	}

	v1PaymentMethods := core.NewBaseCollection("v1_paymentMethods")
	v1PaymentMethods.Fields.Add(
		&core.TextField{Name: "name", Required: true},
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1, Required: true},
		&core.TextField{Name: "color"},
		&core.TextField{Name: "icon"},
		&core.BoolField{Name: "enabled"},
		&core.NumberField{Name: "weight"},
	)
	if err := app.Save(v1PaymentMethods); err != nil {
		t.Fatalf("failed to create v1_paymentMethods: %v", err)
	}

	v1SpentTypes := core.NewBaseCollection("v1_spentTypes")
	v1SpentTypes.Fields.Add(
		&core.TextField{Name: "name", Required: true},
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1},
		&core.TextField{Name: "color"},
		&core.TextField{Name: "icon"},
		&core.BoolField{Name: "enabled"},
		&core.NumberField{Name: "weight"},
		&core.NumberField{Name: "budget_per_month"},
		&core.RelationField{Name: "default_payment", CollectionId: v1PaymentMethods.Id, MaxSelect: 1},
	)
	if err := app.Save(v1SpentTypes); err != nil {
		t.Fatalf("failed to create v1_spentTypes: %v", err)
	}

	v1SpentRecords := core.NewBaseCollection("v1_spentRecords")
	v1SpentRecords.Fields.Add(
		&core.TextField{Name: "name", Required: true},
		&core.TextField{Name: "description"},
		&core.NumberField{Name: "price"},
		&core.RelationField{Name: "type", CollectionId: v1SpentTypes.Id, MaxSelect: 1},
		&core.RelationField{Name: "payment", CollectionId: v1PaymentMethods.Id, MaxSelect: 1},
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1, Required: true},
		&core.AutodateField{Name: "created", OnCreate: true},
		&core.AutodateField{Name: "updated", OnCreate: true, OnUpdate: true},
	)
	if err := app.Save(v1SpentRecords); err != nil {
		t.Fatalf("failed to create v1_spentRecords: %v", err)
	}

	v1SpentPresets := core.NewBaseCollection("v1_spentPresets")
	v1SpentPresets.Fields.Add(
		&core.TextField{Name: "name"},
		&core.TextField{Name: "description"},
		&core.NumberField{Name: "price"},
		&core.RelationField{Name: "payment", CollectionId: v1PaymentMethods.Id, MaxSelect: 1},
		&core.RelationField{Name: "type", CollectionId: v1SpentTypes.Id, MaxSelect: 1},
		&core.NumberField{Name: "weight"},
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1},
	)
	if err := app.Save(v1SpentPresets); err != nil {
		t.Fatalf("failed to create v1_spentPresets: %v", err)
	}

	v1SubPlans := core.NewBaseCollection("v1_subscriptionPlans")
	v1SubPlans.Fields.Add(
		&core.TextField{Name: "name", Required: true},
		&core.TextField{Name: "description"},
		&core.NumberField{Name: "price"},
		&core.NumberField{Name: "renew_period_month"},
		&core.BoolField{Name: "active"},
		&core.DateField{Name: "start_date"},
		&core.DateField{Name: "end_date"},
		&core.RelationField{Name: "owned_by", CollectionId: usersCol.Id, MaxSelect: 1},
		&core.RelationField{Name: "payment", CollectionId: v1PaymentMethods.Id, MaxSelect: 1},
		&core.DateField{Name: "created"},
	)
	if err := app.Save(v1SubPlans); err != nil {
		t.Fatalf("failed to create v1_subscriptionPlans: %v", err)
	}

	// Seed User A settings: color_mode="system", empty fav_currency
	usA := core.NewRecord(v1UserSettings)
	usA.Set("owned_by", uA.Id)
	usA.Set("color_mode", "system")
	usA.Set("fav_currency", "")
	if err := app.Save(usA); err != nil {
		t.Fatalf("failed to save usA: %v", err)
	}

	// User A has one disabled paymentMethod and one enabled paymentMethod
	pmDisabled := core.NewRecord(v1PaymentMethods)
	pmDisabled.Id = "pmdisabled00001"
	pmDisabled.Set("owned_by", uA.Id)
	pmDisabled.Set("name", "Old Card")
	pmDisabled.Set("enabled", false)
	if err := app.Save(pmDisabled); err != nil {
		t.Fatalf("failed to save pmDisabled: %v", err)
	}

	pmEnabled := core.NewRecord(v1PaymentMethods)
	pmEnabled.Id = "pmenabled000002"
	pmEnabled.Set("owned_by", uA.Id)
	pmEnabled.Set("name", "Octopus")
	pmEnabled.Set("enabled", true)
	if err := app.Save(pmEnabled); err != nil {
		t.Fatalf("failed to save pmEnabled: %v", err)
	}

	// User A spentRecord with price = 0 and payment = ""
	srZero := core.NewRecord(v1SpentRecords)
	srZero.Id = "srzero000000001"
	srZero.Set("owned_by", uA.Id)
	srZero.Set("payment", "")
	srZero.Set("name", "Free Sample")
	srZero.Set("price", 0)
	if err := app.Save(srZero); err != nil {
		t.Fatalf("failed to save srZero: %v", err)
	}

	// User B spentRecord with payment = "" (and no accounts exist for User B)
	srNoAcc := core.NewRecord(v1SpentRecords)
	srNoAcc.Id = "srnoacc00000002"
	srNoAcc.Set("owned_by", uB.Id)
	srNoAcc.Set("payment", "")
	srNoAcc.Set("name", "Cash Snack")
	srNoAcc.Set("price", 15.5)
	if err := app.Save(srNoAcc); err != nil {
		t.Fatalf("failed to save srNoAcc: %v", err)
	}

	// User A subscriptionPlan with payment = "", renew_period_month = 24, empty start_date, created in the past
	pastCreated := time.Date(2023, 3, 10, 0, 0, 0, 0, time.UTC)
	sub24A := core.NewRecord(v1SubPlans)
	sub24A.Id = "sub24a000000001"
	sub24A.Set("owned_by", uA.Id)
	sub24A.Set("payment", "")
	sub24A.Set("name", "2-Year Domain")
	sub24A.Set("price", 200)
	sub24A.Set("renew_period_month", 24)
	sub24A.Set("created", pastCreated)
	sub24A.Set("active", true)
	if err := app.Save(sub24A); err != nil {
		t.Fatalf("failed to save sub24A: %v", err)
	}

	// User B subscriptionPlan with payment = "" (reuses "Default / Legacy" account)
	subB := core.NewRecord(v1SubPlans)
	subB.Id = "subb00000000002"
	subB.Set("owned_by", uB.Id)
	subB.Set("payment", "")
	subB.Set("name", "Cloud Backup")
	subB.Set("price", 10)
	subB.Set("renew_period_month", 24)
	subB.Set("created", pastCreated)
	subB.Set("active", true)
	if err := app.Save(subB); err != nil {
		t.Fatalf("failed to save subB: %v", err)
	}

	if err := migrateV1ToV2(app); err != nil {
		t.Fatalf("migrateV1ToV2 failed: %v", err)
	}

	// 1. Verify color_mode = "system"
	usRecords, err := app.FindAllRecords("userSettings")
	if err != nil || len(usRecords) != 1 {
		t.Fatalf("expected 1 userSettings, got %d (err=%v)", len(usRecords), err)
	}
	if usRecords[0].GetString("colorMode") != "system" {
		t.Errorf("expected colorMode=system, got %q", usRecords[0].GetString("colorMode"))
	}
	var uAFav []string
	if err := usRecords[0].UnmarshalJSONField("favCurrencies", &uAFav); err != nil || !reflect.DeepEqual(uAFav, []string{"HKD", "TWD", "JPY", "USD"}) {
		t.Errorf("expected uA favCurrencies=[HKD TWD JPY USD], got %v (err=%v)", uAFav, err)
	}

	// 2. Verify empty fav_currency -> "HKD"
	accEnabled, err := app.FindRecordById("accounts", pmEnabled.Id)
	if err != nil {
		t.Fatalf("expected account %s: %v", pmEnabled.Id, err)
	}
	if accEnabled.GetString("currency") != "HKD" {
		t.Errorf("expected HKD for empty fav_currency, got %q", accEnabled.GetString("currency"))
	}

	// 3. Verify price=0 and payment="" fallback to first enabled account (pmEnabled) for User A
	txZero, err := app.FindRecordById("transactions", srZero.Id)
	if err != nil {
		t.Fatalf("expected transaction %s: %v", srZero.Id, err)
	}
	if txZero.GetInt("amount") != 0 {
		t.Errorf("expected amount=0, got %d", txZero.GetInt("amount"))
	}
	if txZero.GetString("accountId") != pmEnabled.Id {
		t.Errorf("expected fallback accountId=%s (first enabled), got %q", pmEnabled.Id, txZero.GetString("accountId"))
	}
	if txZero.GetString("currency") != "HKD" {
		t.Errorf("expected currency=HKD, got %q", txZero.GetString("currency"))
	}

	// 4. Verify User B created a single "Default / Legacy" account with HKD
	uBAccounts, err := app.FindRecordsByFilter("accounts", "userId = {:uid}", "", 10, 0, map[string]any{"uid": uB.Id})
	if err != nil || len(uBAccounts) != 1 {
		t.Fatalf("expected 1 Default / Legacy account for uB, got %d (err=%v)", len(uBAccounts), err)
	}
	if uBAccounts[0].GetString("name") != "Default / Legacy" || uBAccounts[0].GetString("currency") != "HKD" {
		t.Errorf("unexpected Default / Legacy account: name=%q cur=%q", uBAccounts[0].GetString("name"), uBAccounts[0].GetString("currency"))
	}
	txNoAcc, err := app.FindRecordById("transactions", srNoAcc.Id)
	if err != nil {
		t.Fatalf("expected transaction %s: %v", srNoAcc.Id, err)
	}
	if txNoAcc.GetString("accountId") != uBAccounts[0].Id {
		t.Errorf("expected txNoAcc accountId=%s, got %q", uBAccounts[0].Id, txNoAcc.GetString("accountId"))
	}

	// 5. Verify renew_period_month = 24 and empty start_date anchored from created
	now := time.Now().UTC()
	todayMidnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)

	rp24A, err := app.FindRecordById("recurringPlans", sub24A.Id)
	if err != nil {
		t.Fatalf("expected recurringPlan %s: %v", sub24A.Id, err)
	}
	if rp24A.GetString("rrule") != "FREQ=MONTHLY;INTERVAL=24" {
		t.Errorf("expected rrule=FREQ=MONTHLY;INTERVAL=24, got %q", rp24A.GetString("rrule"))
	}
	if rp24A.GetString("accountId") != pmEnabled.Id {
		t.Errorf("expected rp24A accountId=%s, got %q", pmEnabled.Id, rp24A.GetString("accountId"))
	}
	dueA := rp24A.GetDateTime("nextDueDate").Time().UTC()
	if dueA.Before(todayMidnight) {
		t.Errorf("expected rp24A nextDueDate %v >= today %v", dueA, todayMidnight)
	}
	if dueA.Day() != pastCreated.Day() || dueA.Month() != pastCreated.Month() {
		t.Errorf("expected rp24A nextDueDate anchored to created (%v), got %v", pastCreated, dueA)
	}

	rpB, err := app.FindRecordById("recurringPlans", subB.Id)
	if err != nil {
		t.Fatalf("expected recurringPlan %s: %v", subB.Id, err)
	}
	if rpB.GetString("accountId") != uBAccounts[0].Id {
		t.Errorf("expected rpB accountId=%s, got %q", uBAccounts[0].Id, rpB.GetString("accountId"))
	}
}
