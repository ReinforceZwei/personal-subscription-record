package migrations

import (
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	m "ganigeorgiev.com/pocketbase/pocketbase/migrations"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"
)

func init() {
	m.Register(func(app core.App) error {
		// 1. Delete v1 views if present.
		for _, viewName := range []string{
			"spentRecordNames",
			"spentSumByMonth",
			"spentSumByTypeMonth",
		} {
			if col, err := app.FindCollectionByNameOrId(viewName); err == nil {
				if err := app.Delete(col); err != nil {
					return err
				}
			}
		}

		// 2. Rename v1 base collections if present to v1_<name>.
		for _, name := range []string{
			"paymentMethods",
			"spentTypes",
			"spentRecords",
			"subscriptionPlans",
			"spentPresets",
			"userSettings",
			"budgetHistory",
		} {
			if col, err := app.FindCollectionByNameOrId(name); err == nil {
				col.Name = "v1_" + name
				if err := app.Save(col); err != nil {
					return err
				}
			}
		}

		usersCol, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}

		setUserScopedRules := func(c *core.Collection) {
			rule := types.Pointer(`@request.auth.id != "" && userId = @request.auth.id`)
			c.ListRule = rule
			c.ViewRule = rule
			c.CreateRule = rule
			c.UpdateRule = rule
			c.DeleteRule = rule
		}

		addTimestamps := func(c *core.Collection) {
			c.Fields.Add(
				&core.AutodateField{
					Name:     "created",
					OnCreate: true,
				},
				&core.AutodateField{
					Name:     "updated",
					OnCreate: true,
					OnUpdate: true,
				},
			)
		}

		// 3. Create v2 collections in dependency order.

		// 3a. accounts
		accountsCol := core.NewBaseCollection("accounts")
		setUserScopedRules(accountsCol)
		accountsCol.Fields.Add(
			&core.RelationField{
				Name:         "userId",
				CollectionId: usersCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.TextField{
				Name:     "name",
				Required: true,
			},
			&core.TextField{
				Name: "description",
			},
			&core.TextField{
				Name:     "currency",
				Required: true,
			},
			&core.TextField{
				Name: "icon",
			},
			&core.TextField{
				Name: "color",
			},
			&core.BoolField{
				Name: "enabled",
			},
		)
		addTimestamps(accountsCol)
		if err := app.Save(accountsCol); err != nil {
			return err
		}

		// 3b. tags
		tagsCol := core.NewBaseCollection("tags")
		setUserScopedRules(tagsCol)
		tagsCol.Fields.Add(
			&core.RelationField{
				Name:         "userId",
				CollectionId: usersCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.TextField{
				Name:     "name",
				Required: true,
			},
			&core.TextField{
				Name: "color",
			},
			&core.BoolField{
				Name: "enabled",
			},
		)
		addTimestamps(tagsCol)
		tagsCol.AddIndex("idx_tags_userId_name", true, "userId, name", "")
		if err := app.Save(tagsCol); err != nil {
			return err
		}

		// 3c. categories
		categoriesCol := core.NewBaseCollection("categories")
		setUserScopedRules(categoriesCol)
		categoriesCol.Fields.Add(
			&core.RelationField{
				Name:         "userId",
				CollectionId: usersCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.TextField{
				Name:     "name",
				Required: true,
			},
			&core.TextField{
				Name: "description",
			},
			&core.TextField{
				Name: "color",
			},
			&core.TextField{
				Name: "icon",
			},
			&core.NumberField{
				Name:    "weight",
				OnlyInt: true,
			},
			&core.BoolField{
				Name: "enabled",
			},
			&core.RelationField{
				Name:         "defaultAccountId",
				CollectionId: accountsCol.Id,
				MaxSelect:    1,
			},
		)
		addTimestamps(categoriesCol)
		if err := app.Save(categoriesCol); err != nil {
			return err
		}

		// 3d. payees
		payeesCol := core.NewBaseCollection("payees")
		setUserScopedRules(payeesCol)
		payeesCol.Fields.Add(
			&core.RelationField{
				Name:         "userId",
				CollectionId: usersCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.TextField{
				Name:     "name",
				Required: true,
			},
			&core.TextField{
				Name: "description",
			},
			&core.BoolField{
				Name: "enabled",
			},
		)
		addTimestamps(payeesCol)
		payeesCol.AddIndex("idx_payees_userId_name", true, "userId, name", "")
		if err := app.Save(payeesCol); err != nil {
			return err
		}

		// 3e. userSettings
		userSettingsCol := core.NewBaseCollection("userSettings")
		setUserScopedRules(userSettingsCol)
		userSettingsCol.Fields.Add(
			&core.RelationField{
				Name:         "userId",
				CollectionId: usersCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.SelectField{
				Name:      "colorMode",
				Values:    []string{"light", "dark", "system"},
				MaxSelect: 1,
				Required:  true,
			},
			&core.JSONField{
				Name: "favCurrencies",
			},
		)
		addTimestamps(userSettingsCol)
		userSettingsCol.AddIndex("idx_userSettings_userId", true, "userId", "")
		if err := app.Save(userSettingsCol); err != nil {
			return err
		}

		// 3f. recurringPlans
		recurringPlansCol := core.NewBaseCollection("recurringPlans")
		setUserScopedRules(recurringPlansCol)
		recurringPlansCol.Fields.Add(
			&core.RelationField{
				Name:         "userId",
				CollectionId: usersCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.TextField{
				Name:     "name",
				Required: true,
			},
			&core.TextField{
				Name: "description",
			},
			&core.TextField{
				Name: "transactionName",
			},
			&core.TextField{
				Name: "transactionDescription",
			},
			&core.SelectField{
				Name:      "type",
				Values:    []string{"expense", "income"},
				MaxSelect: 1,
				Required:  true,
			},
			&core.NumberField{
				Name:     "amount",
				OnlyInt:  true,
				Required: true,
			},
			&core.TextField{
				Name:     "currency",
				Required: true,
			},
			&core.RelationField{
				Name:         "accountId",
				CollectionId: accountsCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.RelationField{
				Name:         "categoryId",
				CollectionId: categoriesCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.RelationField{
				Name:         "payeeId",
				CollectionId: payeesCol.Id,
				MaxSelect:    1,
			},
			&core.RelationField{
				Name:         "tagIds",
				CollectionId: tagsCol.Id,
				MaxSelect:    999,
			},
			&core.TextField{
				Name:     "rrule",
				Required: true,
			},
			&core.DateField{
				Name:     "nextDueDate",
				Required: true,
			},
			&core.BoolField{
				Name: "autoCreate",
			},
			&core.NumberField{
				Name:    "remindBefore",
				OnlyInt: true,
			},
			&core.BoolField{
				Name: "enabled",
			},
		)
		addTimestamps(recurringPlansCol)
		if err := app.Save(recurringPlansCol); err != nil {
			return err
		}

		// 3g. templates
		templatesCol := core.NewBaseCollection("templates")
		setUserScopedRules(templatesCol)
		templatesCol.Fields.Add(
			&core.RelationField{
				Name:         "userId",
				CollectionId: usersCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.TextField{
				Name:     "name",
				Required: true,
			},
			&core.TextField{
				Name: "transactionName",
			},
			&core.TextField{
				Name: "transactionDescription",
			},
			&core.SelectField{
				Name:      "type",
				Values:    []string{"expense", "income"},
				MaxSelect: 1,
				Required:  true,
			},
			&core.NumberField{
				Name:     "amount",
				OnlyInt:  true,
				Required: false,
				Min:      types.Pointer(0.0),
			},
			&core.TextField{
				Name: "currency",
			},
			&core.RelationField{
				Name:         "accountId",
				CollectionId: accountsCol.Id,
				MaxSelect:    1,
			},
			&core.RelationField{
				Name:         "categoryId",
				CollectionId: categoriesCol.Id,
				MaxSelect:    1,
			},
			&core.RelationField{
				Name:         "payeeId",
				CollectionId: payeesCol.Id,
				MaxSelect:    1,
			},
			&core.RelationField{
				Name:         "tagIds",
				CollectionId: tagsCol.Id,
				MaxSelect:    999,
			},
			&core.NumberField{
				Name:    "weight",
				OnlyInt: true,
			},
			&core.BoolField{
				Name: "enabled",
			},
		)
		addTimestamps(templatesCol)
		if err := app.Save(templatesCol); err != nil {
			return err
		}

		// 3h. budgets
		budgetsCol := core.NewBaseCollection("budgets")
		setUserScopedRules(budgetsCol)
		budgetsCol.Fields.Add(
			&core.RelationField{
				Name:         "userId",
				CollectionId: usersCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.TextField{
				Name:     "name",
				Required: true,
			},
			&core.NumberField{
				Name:     "amount",
				OnlyInt:  true,
				Required: true,
			},
			&core.TextField{
				Name:     "currency",
				Required: true,
			},
			&core.SelectField{
				Name:      "period",
				Values:    []string{"weekly", "monthly", "yearly"},
				MaxSelect: 1,
				Required:  true,
			},
			&core.DateField{
				Name:     "startDate",
				Required: true,
			},
			&core.RelationField{
				Name:         "categoryIds",
				CollectionId: categoriesCol.Id,
				MaxSelect:    999,
			},
			&core.RelationField{
				Name:         "tagIds",
				CollectionId: tagsCol.Id,
				MaxSelect:    999,
			},
			&core.RelationField{
				Name:         "payeeIds",
				CollectionId: payeesCol.Id,
				MaxSelect:    999,
			},
			&core.RelationField{
				Name:         "accountIds",
				CollectionId: accountsCol.Id,
				MaxSelect:    999,
			},
			&core.TextField{
				Name: "color",
			},
			&core.BoolField{
				Name: "enabled",
			},
		)
		addTimestamps(budgetsCol)
		if err := app.Save(budgetsCol); err != nil {
			return err
		}

		// 3i. transactions
		transactionsCol := core.NewBaseCollection("transactions")
		setUserScopedRules(transactionsCol)
		transactionsCol.Fields.Add(
			&core.RelationField{
				Name:         "userId",
				CollectionId: usersCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.SelectField{
				Name:      "type",
				Values:    []string{"expense", "income"},
				MaxSelect: 1,
				Required:  true,
			},
			&core.NumberField{
				Name:     "amount",
				OnlyInt:  true,
				Required: false,
				Min:      types.Pointer(0.0),
			},
			&core.TextField{
				Name:     "currency",
				Required: true,
			},
			&core.RelationField{
				Name:         "accountId",
				CollectionId: accountsCol.Id,
				Required:     true,
				MaxSelect:    1,
			},
			&core.NumberField{
				Name:    "accountAmount",
				OnlyInt: true,
			},
			&core.DateField{
				Name:     "date",
				Required: true,
			},
			&core.RelationField{
				Name:         "categoryId",
				CollectionId: categoriesCol.Id,
				MaxSelect:    1,
			},
			&core.RelationField{
				Name:         "payeeId",
				CollectionId: payeesCol.Id,
				MaxSelect:    1,
			},
			&core.TextField{
				Name: "transferGroupId",
			},
			&core.TextField{
				Name: "transactionGroupId",
			},
			&core.TextField{
				Name: "name",
			},
			&core.TextField{
				Name: "description",
			},
			&core.RelationField{
				Name:         "recurringPlanId",
				CollectionId: recurringPlansCol.Id,
				MaxSelect:    1,
			},
			&core.FileField{
				Name:      "attachments",
				MaxSelect: 5,
				MaxSize:   10485760,
				MimeTypes: []string{"image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"},
			},
			&core.RelationField{
				Name:         "tagIds",
				CollectionId: tagsCol.Id,
				MaxSelect:    999,
			},
		)
		addTimestamps(transactionsCol)
		transactionsCol.AddIndex("idx_transactions_userId", false, "userId", "")
		transactionsCol.AddIndex("idx_transactions_date", false, "date", "")
		transactionsCol.AddIndex("idx_transactions_accountId", false, "accountId", "")
		transactionsCol.AddIndex("idx_transactions_categoryId", false, "categoryId", "")
		transactionsCol.AddIndex("idx_transactions_transferGroupId", false, "transferGroupId", "")
		transactionsCol.AddIndex("idx_transactions_transactionGroupId", false, "transactionGroupId", "")
		if err := app.Save(transactionsCol); err != nil {
			return err
		}

		return nil
	}, func(app core.App) error {
		// Delete the 9 v2 collections in reverse dependency order.
		for _, name := range []string{
			"transactions",
			"budgets",
			"templates",
			"recurringPlans",
			"userSettings",
			"payees",
			"categories",
			"tags",
			"accounts",
		} {
			col, err := app.FindCollectionByNameOrId(name)
			if err != nil {
				continue
			}
			if err := app.Delete(col); err != nil {
				return err
			}
		}
		return nil
	})
}
