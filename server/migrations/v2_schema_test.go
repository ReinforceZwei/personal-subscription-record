package migrations

import (
	"testing"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tests"
)

func TestV2SchemaFreshDB(t *testing.T) {
	app, err := tests.NewTestApp()
	if err != nil {
		t.Fatalf("failed to create test app: %v", err)
	}
	defer app.Cleanup()

	expectedCollections := map[string][]string{
		"accounts":       {"userId", "name", "description", "currency", "icon", "color", "enabled", "created", "updated"},
		"tags":           {"userId", "name", "color", "enabled", "created", "updated"},
		"categories":     {"userId", "name", "description", "color", "icon", "weight", "enabled", "defaultAccountId", "created", "updated"},
		"payees":         {"userId", "name", "description", "enabled", "created", "updated"},
		"userSettings":   {"userId", "colorMode", "created", "updated"},
		"recurringPlans": {"userId", "name", "description", "transactionName", "transactionDescription", "type", "amount", "currency", "accountId", "categoryId", "payeeId", "tagIds", "rrule", "nextDueDate", "autoCreate", "remindBefore", "enabled", "created", "updated"},
		"templates":      {"userId", "name", "transactionName", "transactionDescription", "type", "amount", "currency", "accountId", "categoryId", "payeeId", "tagIds", "weight", "enabled", "created", "updated"},
		"budgets":        {"userId", "name", "amount", "currency", "period", "startDate", "categoryIds", "tagIds", "payeeIds", "accountIds", "color", "enabled", "created", "updated"},
		"transactions":   {"userId", "type", "amount", "currency", "accountId", "accountAmount", "date", "categoryId", "payeeId", "transferGroupId", "transactionGroupId", "name", "description", "recurringPlanId", "attachments", "tagIds", "created", "updated"},
	}

	const expectedRule = `@request.auth.id != "" && userId = @request.auth.id`

	for name, fields := range expectedCollections {
		col, err := app.FindCollectionByNameOrId(name)
		if err != nil {
			t.Fatalf("expected collection %q to exist: %v", name, err)
		}

		for _, rule := range []*string{col.ListRule, col.ViewRule, col.CreateRule, col.UpdateRule, col.DeleteRule} {
			if rule == nil || *rule != expectedRule {
				t.Errorf("collection %q: expected rule %q, got %v", name, expectedRule, rule)
			}
		}

		for _, fieldName := range fields {
			if col.Fields.GetByName(fieldName) == nil {
				t.Errorf("collection %q: missing field %q", name, fieldName)
			}
		}
	}

	expectedIndexes := map[string][]string{
		"tags":         {"idx_tags_userId_name"},
		"payees":       {"idx_payees_userId_name"},
		"userSettings": {"idx_userSettings_userId"},
		"transactions": {
			"idx_transactions_userId",
			"idx_transactions_date",
			"idx_transactions_accountId",
			"idx_transactions_categoryId",
			"idx_transactions_transferGroupId",
			"idx_transactions_transactionGroupId",
		},
	}

	for colName, idxNames := range expectedIndexes {
		col, err := app.FindCollectionByNameOrId(colName)
		if err != nil {
			t.Fatalf("expected collection %q to exist: %v", colName, err)
		}
		for _, idxName := range idxNames {
			if col.GetIndex(idxName) == "" {
				t.Errorf("collection %q: missing index %q", colName, idxName)
			}
		}
	}

	accountsCol, err := app.FindCollectionByNameOrId("accounts")
	if err != nil {
		t.Fatalf("accounts collection not found: %v", err)
	}
	categoriesCol, err := app.FindCollectionByNameOrId("categories")
	if err != nil {
		t.Fatalf("categories collection not found: %v", err)
	}
	defaultAccField, ok := categoriesCol.Fields.GetByName("defaultAccountId").(*core.RelationField)
	if !ok {
		t.Fatalf("categories.defaultAccountId is not a *core.RelationField")
	}
	if defaultAccField.CollectionId != accountsCol.Id || defaultAccField.MaxSelect != 1 {
		t.Errorf("categories.defaultAccountId: expected CollectionId=%q MaxSelect=1, got CollectionId=%q MaxSelect=%d", accountsCol.Id, defaultAccField.CollectionId, defaultAccField.MaxSelect)
	}

	budgetsCol, err := app.FindCollectionByNameOrId("budgets")
	if err != nil {
		t.Fatalf("budgets collection not found: %v", err)
	}
	if _, ok := budgetsCol.Fields.GetByName("color").(*core.TextField); !ok {
		t.Fatalf("budgets.color is not a *core.TextField")
	}
}
