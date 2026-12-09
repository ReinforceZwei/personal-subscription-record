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

func seedTransactionFixtures(t *testing.T, app core.App) (user, usdAccount, jpyAccount *core.Record) {
	t.Helper()

	usersCol, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatalf("find users collection: %v", err)
	}
	user = core.NewRecord(usersCol)
	user.Set("email", "tx-test@example.com")
	user.SetPassword("password123456")
	if err := app.Save(user); err != nil {
		t.Fatalf("save user: %v", err)
	}

	accountsCol, err := app.FindCollectionByNameOrId("accounts")
	if err != nil {
		t.Fatalf("find accounts collection: %v", err)
	}

	usdAccount = core.NewRecord(accountsCol)
	usdAccount.Set("userId", user.Id)
	usdAccount.Set("name", "USD Bank")
	usdAccount.Set("currency", "USD")
	usdAccount.Set("enabled", true)
	if err := app.Save(usdAccount); err != nil {
		t.Fatalf("save usdAccount: %v", err)
	}

	jpyAccount = core.NewRecord(accountsCol)
	jpyAccount.Set("userId", user.Id)
	jpyAccount.Set("name", "JPY Wallet")
	jpyAccount.Set("currency", "JPY")
	jpyAccount.Set("enabled", true)
	if err := app.Save(jpyAccount); err != nil {
		t.Fatalf("save jpyAccount: %v", err)
	}

	return user, usdAccount, jpyAccount
}

func newTransactionRecord(t *testing.T, app core.App, user, account *core.Record, txType string, amount int, currency string) *core.Record {
	t.Helper()

	txsCol, err := app.FindCollectionByNameOrId("transactions")
	if err != nil {
		t.Fatalf("find transactions collection: %v", err)
	}
	dt, err := types.ParseDateTime(time.Date(2026, 4, 15, 12, 0, 0, 0, time.UTC))
	if err != nil {
		t.Fatalf("parse date: %v", err)
	}

	tx := core.NewRecord(txsCol)
	tx.Set("userId", user.Id)
	tx.Set("type", txType)
	tx.Set("amount", amount)
	tx.Set("currency", currency)
	tx.Set("accountId", account.Id)
	tx.Set("date", dt)
	return tx
}

func TestTransactionTransferGroupValidation(t *testing.T) {
	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("create test app: %v", err)
	}
	defer app.Cleanup()

	hooks.NewTransactionHooks().Register(app)
	user, usdAccount, _ := seedTransactionFixtures(t, app)

	// Leg 1 succeeds.
	leg1 := newTransactionRecord(t, app, user, usdAccount, "expense", 10000, "USD")
	leg1.Set("transferGroupId", "grp-1")
	if err := app.Save(leg1); err != nil {
		t.Fatalf("expected leg1 to save, got: %v", err)
	}

	// Leg 2 succeeds.
	leg2 := newTransactionRecord(t, app, user, usdAccount, "income", 10000, "USD")
	leg2.Set("transferGroupId", "grp-1")
	if err := app.Save(leg2); err != nil {
		t.Fatalf("expected leg2 to save, got: %v", err)
	}

	// Leg 3 in the same transferGroupId must be rejected.
	leg3 := newTransactionRecord(t, app, user, usdAccount, "expense", 5000, "USD")
	leg3.Set("transferGroupId", "grp-1")
	if err := app.Save(leg3); err == nil {
		t.Fatal("expected 3rd leg in transferGroupId to be rejected, got nil")
	}

	// Updating an existing leg in a 2-leg group must succeed.
	leg1.Set("name", "Updated transfer out")
	if err := app.Save(leg1); err != nil {
		t.Fatalf("expected updating existing leg1 to succeed, got: %v", err)
	}

	// Setting both transferGroupId and transactionGroupId must be rejected.
	conflicting := newTransactionRecord(t, app, user, usdAccount, "expense", 2500, "USD")
	conflicting.Set("transferGroupId", "grp-2")
	conflicting.Set("transactionGroupId", "txgrp-1")
	if err := app.Save(conflicting); err == nil {
		t.Fatal("expected error when both transferGroupId and transactionGroupId are set, got nil")
	}
}

func TestTransactionAccountAmountValidation(t *testing.T) {
	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("create test app: %v", err)
	}
	defer app.Cleanup()

	hooks.NewTransactionHooks().Register(app)
	user, usdAccount, jpyAccount := seedTransactionFixtures(t, app)

	// Same currency (USD tx on USD account): omitted accountAmount is allowed.
	sameCurrency := newTransactionRecord(t, app, user, usdAccount, "expense", 1500, "USD")
	if err := app.Save(sameCurrency); err != nil {
		t.Fatalf("expected same-currency tx without accountAmount to save, got: %v", err)
	}

	// Different currency (USD tx on JPY account) without accountAmount must be rejected.
	crossCurrencyMissing := newTransactionRecord(t, app, user, jpyAccount, "expense", 1500, "USD")
	if err := app.Save(crossCurrencyMissing); err == nil {
		t.Fatal("expected cross-currency tx without accountAmount to be rejected, got nil")
	}

	// Different currency with accountAmount <= 0 must be rejected.
	crossCurrencyZero := newTransactionRecord(t, app, user, jpyAccount, "expense", 1500, "USD")
	crossCurrencyZero.Set("accountAmount", 0)
	if err := app.Save(crossCurrencyZero); err == nil {
		t.Fatal("expected cross-currency tx with accountAmount=0 to be rejected, got nil")
	}

	// Different currency with accountAmount > 0 must succeed.
	crossCurrencyValid := newTransactionRecord(t, app, user, jpyAccount, "expense", 1500, "USD")
	crossCurrencyValid.Set("accountAmount", 2250)
	if err := app.Save(crossCurrencyValid); err != nil {
		t.Fatalf("expected cross-currency tx with accountAmount > 0 to save, got: %v", err)
	}
}
