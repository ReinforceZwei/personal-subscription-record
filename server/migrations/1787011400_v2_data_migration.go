package migrations

import (
	"encoding/json"
	"fmt"
	"math"
	"strings"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	m "ganigeorgiev.com/pocketbase/pocketbase/migrations"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"
)

func init() {
	m.Register(func(app core.App) error {
		return migrateV1ToV2(app)
	}, func(app core.App) error {
		// v1_* collections are retained for verification and rollback;
		// v2 collections are dropped by 1787011300_v2_schema.go's down migration.
		return nil
	})
}

func migrateV1ToV2(app core.App) error {
	v1Names := []string{
		"v1_userSettings",
		"v1_paymentMethods",
		"v1_spentTypes",
		"v1_spentRecords",
		"v1_spentPresets",
		"v1_subscriptionPlans",
	}

	hasV1 := false
	for _, name := range v1Names {
		if _, err := app.FindCollectionByNameOrId(name); err == nil {
			hasV1 = true
			break
		}
	}
	if !hasV1 {
		return nil
	}

	// Idempotency: skip if any v2 collection already contains migrated records.
	v2Names := []string{
		"userSettings",
		"accounts",
		"categories",
		"budgets",
		"payees",
		"transactions",
		"templates",
		"recurringPlans",
	}
	for _, name := range v2Names {
		count, err := app.CountRecords(name)
		if err != nil {
			return err
		}
		if count > 0 {
			return nil
		}
	}

	return app.RunInTransaction(func(txApp core.App) error {
		userSettingsCol, err := txApp.FindCollectionByNameOrId("userSettings")
		if err != nil {
			return err
		}
		accountsCol, err := txApp.FindCollectionByNameOrId("accounts")
		if err != nil {
			return err
		}
		categoriesCol, err := txApp.FindCollectionByNameOrId("categories")
		if err != nil {
			return err
		}
		budgetsCol, err := txApp.FindCollectionByNameOrId("budgets")
		if err != nil {
			return err
		}
		payeesCol, err := txApp.FindCollectionByNameOrId("payees")
		if err != nil {
			return err
		}
		transactionsCol, err := txApp.FindCollectionByNameOrId("transactions")
		if err != nil {
			return err
		}
		templatesCol, err := txApp.FindCollectionByNameOrId("templates")
		if err != nil {
			return err
		}
		recurringPlansCol, err := txApp.FindCollectionByNameOrId("recurringPlans")
		if err != nil {
			return err
		}

		now := time.Now().UTC()
		monthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)

		userCurrency := make(map[string]string)
		getUserCurrency := func(userId string) string {
			if c, ok := userCurrency[userId]; ok && c != "" {
				return c
			}
			return "HKD"
		}

		// 1. v1_userSettings -> userSettings (+ optional all-categories budget)
		if v1UserSettings, err := txApp.FindCollectionByNameOrId("v1_userSettings"); err == nil {
			records, err := txApp.FindAllRecords(v1UserSettings)
			if err != nil {
				return err
			}
			for _, rec := range records {
				userId := rec.GetString("owned_by")
				if userId == "" {
					continue
				}

				favCurrencies := parseFavCurrencies(rec.Get("fav_currency"))
				favCur := ""
				if len(favCurrencies) > 0 {
					favCur = favCurrencies[0]
				} else {
					favCur = "HKD"
					favCurrencies = []string{"HKD", "TWD", "JPY", "USD"}
				}
				userCurrency[userId] = favCur

				colorMode := rec.GetString("color_mode")
				if colorMode != "light" && colorMode != "dark" && colorMode != "system" {
					colorMode = "light"
				}

				newRec := core.NewRecord(userSettingsCol)
				newRec.Set("userId", userId)
				newRec.Set("colorMode", colorMode)
				newRec.Set("favCurrencies", favCurrencies)
				if err := txApp.Save(newRec); err != nil {
					return err
				}

				if budget := rec.GetFloat("budget_per_month"); budget > 0 {
					bRec := core.NewRecord(budgetsCol)
					bRec.Set("userId", userId)
					bRec.Set("name", "Monthly Budget")
					bRec.Set("amount", toMinorUnits(budget, favCur))
					bRec.Set("currency", favCur)
					bRec.Set("period", "monthly")
					bRec.Set("startDate", monthStart)
					bRec.Set("categoryIds", []string{})
					bRec.Set("tagIds", []string{})
					bRec.Set("payeeIds", []string{})
					bRec.Set("accountIds", []string{})
					bRec.Set("enabled", true)
					if err := txApp.Save(bRec); err != nil {
						return err
					}
				}
			}
		}

		// 2. v1_paymentMethods -> accounts
		accountCurrency := make(map[string]string)
		accountExists := make(map[string]bool)
		firstEnabledAccountByUser := make(map[string]string)
		firstAnyAccountByUser := make(map[string]string)
		if v1PaymentMethods, err := txApp.FindCollectionByNameOrId("v1_paymentMethods"); err == nil {
			records, err := txApp.FindAllRecords(v1PaymentMethods)
			if err != nil {
				return err
			}
			for _, rec := range records {
				userId := rec.GetString("owned_by")
				if userId == "" {
					continue
				}
				cur := getUserCurrency(userId)

				newRec := core.NewRecord(accountsCol)
				newRec.Id = rec.Id
				newRec.Set("userId", userId)
				newRec.Set("name", rec.GetString("name"))
				newRec.Set("description", "")
				newRec.Set("currency", cur)
				newRec.Set("icon", rec.GetString("icon"))
				newRec.Set("color", rec.GetString("color"))
				newRec.Set("enabled", rec.GetBool("enabled"))
				if err := txApp.Save(newRec); err != nil {
					return err
				}

				accountCurrency[rec.Id] = cur
				accountExists[rec.Id] = true
				if rec.GetBool("enabled") && firstEnabledAccountByUser[userId] == "" {
					firstEnabledAccountByUser[userId] = rec.Id
				}
				if firstAnyAccountByUser[userId] == "" {
					firstAnyAccountByUser[userId] = rec.Id
				}
			}
		}

		getOrCreateFallbackAccount := func(userId string) (string, error) {
			if id := firstEnabledAccountByUser[userId]; id != "" {
				return id, nil
			}
			if id := firstAnyAccountByUser[userId]; id != "" {
				return id, nil
			}
			cur := getUserCurrency(userId)
			accRec := core.NewRecord(accountsCol)
			accRec.Set("userId", userId)
			accRec.Set("name", "Default / Legacy")
			accRec.Set("description", "")
			accRec.Set("currency", cur)
			accRec.Set("enabled", true)
			if err := txApp.Save(accRec); err != nil {
				return "", err
			}
			accountCurrency[accRec.Id] = cur
			accountExists[accRec.Id] = true
			firstEnabledAccountByUser[userId] = accRec.Id
			firstAnyAccountByUser[userId] = accRec.Id
			return accRec.Id, nil
		}

		// 3. v1_spentTypes -> categories (+ budgets when budget_per_month > 0)
		categoryExists := make(map[string]bool)
		firstCategoryByUser := make(map[string]string)
		subsCategoryByUser := make(map[string]string)
		if v1SpentTypes, err := txApp.FindCollectionByNameOrId("v1_spentTypes"); err == nil {
			records, err := txApp.FindAllRecords(v1SpentTypes)
			if err != nil {
				return err
			}
			for _, rec := range records {
				userId := rec.GetString("owned_by")
				if userId == "" {
					continue
				}
				name := rec.GetString("name")
				enabled := rec.GetBool("enabled")

				newRec := core.NewRecord(categoriesCol)
				newRec.Id = rec.Id
				newRec.Set("userId", userId)
				newRec.Set("name", name)
				newRec.Set("description", "")
				newRec.Set("color", rec.GetString("color"))
				newRec.Set("icon", rec.GetString("icon"))
				newRec.Set("weight", rec.GetInt("weight"))
				newRec.Set("enabled", enabled)
				if defaultAccId := rec.GetString("default_payment"); defaultAccId != "" && accountExists[defaultAccId] {
					newRec.Set("defaultAccountId", defaultAccId)
				}
				if err := txApp.Save(newRec); err != nil {
					return err
				}

				categoryExists[rec.Id] = true
				if strings.EqualFold(strings.TrimSpace(name), "Subscriptions") {
					subsCategoryByUser[userId] = rec.Id
				}
				if enabled && firstCategoryByUser[userId] == "" {
					firstCategoryByUser[userId] = rec.Id
				}

				if budget := rec.GetFloat("budget_per_month"); budget > 0 {
					cur := getUserCurrency(userId)
					bRec := core.NewRecord(budgetsCol)
					bRec.Set("userId", userId)
					bRec.Set("name", name)
					bRec.Set("amount", toMinorUnits(budget, cur))
					bRec.Set("currency", cur)
					bRec.Set("period", "monthly")
					bRec.Set("startDate", monthStart)
					bRec.Set("categoryIds", []string{rec.Id})
					bRec.Set("tagIds", []string{})
					bRec.Set("payeeIds", []string{})
					bRec.Set("accountIds", []string{})
					bRec.Set("enabled", enabled)
					if err := txApp.Save(bRec); err != nil {
						return err
					}
				}
			}
		}

		// 4 & 5. v1_spentRecords -> payees (deduplicated) + transactions
		payeeMap := make(map[string]map[string]string) // userId -> trimmed name -> payeeId
		if v1SpentRecords, err := txApp.FindCollectionByNameOrId("v1_spentRecords"); err == nil {
			records, err := txApp.FindAllRecords(v1SpentRecords)
			if err != nil {
				return err
			}

			// 4. Distinct (owned_by, name) -> payees
			for _, rec := range records {
				userId := rec.GetString("owned_by")
				name := strings.TrimSpace(rec.GetString("name"))
				if userId == "" || name == "" {
					continue
				}
				if payeeMap[userId] == nil {
					payeeMap[userId] = make(map[string]string)
				}
				if _, exists := payeeMap[userId][name]; !exists {
					pRec := core.NewRecord(payeesCol)
					pRec.Set("userId", userId)
					pRec.Set("name", name)
					pRec.Set("description", "")
					pRec.Set("enabled", true)
					if err := txApp.Save(pRec); err != nil {
						return err
					}
					payeeMap[userId][name] = pRec.Id
				}
			}

			// 5. v1_spentRecords -> transactions
			for _, rec := range records {
				userId := rec.GetString("owned_by")
				if userId == "" {
					continue
				}
				accountId := rec.GetString("payment")
				if !accountExists[accountId] {
					var err error
					accountId, err = getOrCreateFallbackAccount(userId)
					if err != nil {
						return err
					}
				}

				cur := accountCurrency[accountId]
				if cur == "" {
					cur = getUserCurrency(userId)
				}

				rawName := rec.GetString("name")
				trimmedName := strings.TrimSpace(rawName)
				payeeId := ""
				if payeeMap[userId] != nil {
					payeeId = payeeMap[userId][trimmedName]
				}

				date := rec.GetDateTime("created")
				if date.IsZero() {
					date = types.NowDateTime()
				}

				tRec := core.NewRecord(transactionsCol)
				tRec.Id = rec.Id
				tRec.Set("userId", userId)
				tRec.Set("type", "expense")
				tRec.Set("amount", toMinorUnits(rec.GetFloat("price"), cur))
				tRec.Set("currency", cur)
				tRec.Set("accountId", accountId)
				tRec.Set("accountAmount", 0)
				tRec.Set("date", date)
				if categoryId := rec.GetString("type"); categoryExists[categoryId] {
					tRec.Set("categoryId", categoryId)
				}
				if payeeId != "" {
					tRec.Set("payeeId", payeeId)
				}
				tRec.Set("name", rawName)
				tRec.Set("description", rec.GetString("description"))
				tRec.Set("transferGroupId", "")
				tRec.Set("transactionGroupId", "")
				tRec.Set("recurringPlanId", "")
				tRec.Set("tagIds", []string{})
				if err := txApp.Save(tRec); err != nil {
					return err
				}
			}
		}

		// 6. v1_spentPresets -> templates
		if v1SpentPresets, err := txApp.FindCollectionByNameOrId("v1_spentPresets"); err == nil {
			records, err := txApp.FindAllRecords(v1SpentPresets)
			if err != nil {
				return err
			}
			for _, rec := range records {
				userId := rec.GetString("owned_by")
				if userId == "" {
					continue
				}

				rawName := rec.GetString("name")
				name := rawName
				if strings.TrimSpace(name) == "" {
					name = "Template"
				}

				accountId := rec.GetString("payment")
				cur := getUserCurrency(userId)
				if accountExists[accountId] {
					if ac := accountCurrency[accountId]; ac != "" {
						cur = ac
					}
				} else {
					accountId = ""
				}

				categoryId := rec.GetString("type")
				if !categoryExists[categoryId] {
					categoryId = ""
				}

				payeeId := ""
				if payeeMap[userId] != nil {
					payeeId = payeeMap[userId][strings.TrimSpace(rawName)]
				}

				tplRec := core.NewRecord(templatesCol)
				tplRec.Id = rec.Id
				tplRec.Set("userId", userId)
				tplRec.Set("name", name)
				tplRec.Set("transactionName", rawName)
				tplRec.Set("transactionDescription", rec.GetString("description"))
				tplRec.Set("type", "expense")
				if price := rec.GetFloat("price"); price > 0 {
					tplRec.Set("amount", toMinorUnits(price, cur))
				}
				tplRec.Set("currency", cur)
				if accountId != "" {
					tplRec.Set("accountId", accountId)
				}
				if categoryId != "" {
					tplRec.Set("categoryId", categoryId)
				}
				if payeeId != "" {
					tplRec.Set("payeeId", payeeId)
				}
				tplRec.Set("tagIds", []string{})
				tplRec.Set("weight", rec.GetInt("weight"))
				tplRec.Set("enabled", true)
				if err := txApp.Save(tplRec); err != nil {
					return err
				}
			}
		}

		// 7. v1_subscriptionPlans -> recurringPlans
		if v1SubPlans, err := txApp.FindCollectionByNameOrId("v1_subscriptionPlans"); err == nil {
			records, err := txApp.FindAllRecords(v1SubPlans)
			if err != nil {
				return err
			}
			for _, rec := range records {
				userId := rec.GetString("owned_by")
				if userId == "" {
					continue
				}

				accountId := rec.GetString("payment")
				if !accountExists[accountId] {
					var err error
					accountId, err = getOrCreateFallbackAccount(userId)
					if err != nil {
						return err
					}
				}

				cur := accountCurrency[accountId]
				if cur == "" {
					cur = getUserCurrency(userId)
				}

				categoryId := subsCategoryByUser[userId]
				if categoryId == "" {
					categoryId = firstCategoryByUser[userId]
				}
				if categoryId == "" {
					catRec := core.NewRecord(categoriesCol)
					catRec.Set("userId", userId)
					catRec.Set("name", "Subscriptions")
					catRec.Set("description", "")
					catRec.Set("enabled", true)
					if err := txApp.Save(catRec); err != nil {
						return err
					}
					categoryId = catRec.Id
					subsCategoryByUser[userId] = categoryId
					categoryExists[categoryId] = true
				}

				rawName := rec.GetString("name")
				payeeId := ""
				if payeeMap[userId] != nil {
					payeeId = payeeMap[userId][strings.TrimSpace(rawName)]
				}

				months := rec.GetInt("renew_period_month")
				if months <= 0 {
					months = 1
				}
				rrule := buildMonthlyRRule(months)
				nextDue := computeNextDueDate(rec.GetDateTime("start_date"), rec.GetDateTime("created"), months, now)

				rpRec := core.NewRecord(recurringPlansCol)
				rpRec.Id = rec.Id
				rpRec.Set("userId", userId)
				rpRec.Set("name", rawName)
				rpRec.Set("description", rec.GetString("description"))
				rpRec.Set("transactionName", rawName)
				rpRec.Set("transactionDescription", rec.GetString("description"))
				rpRec.Set("type", "expense")
				rpRec.Set("amount", toMinorUnits(rec.GetFloat("price"), cur))
				rpRec.Set("currency", cur)
				rpRec.Set("accountId", accountId)
				rpRec.Set("categoryId", categoryId)
				if payeeId != "" {
					rpRec.Set("payeeId", payeeId)
				}
				rpRec.Set("tagIds", []string{})
				rpRec.Set("rrule", rrule)
				rpRec.Set("nextDueDate", nextDue)
				rpRec.Set("autoCreate", false)
				rpRec.Set("remindBefore", 0)
				rpRec.Set("enabled", rec.GetBool("active"))
				if err := txApp.Save(rpRec); err != nil {
					return err
				}
			}
		}

		return nil
	})
}

func parseFavCurrencies(raw any) []string {
	if raw == nil {
		return nil
	}
	var result []string
	seen := make(map[string]bool)
	add := func(code string) {
		code = strings.ToUpper(strings.TrimSpace(code))
		if code != "" && !seen[code] {
			seen[code] = true
			result = append(result, code)
		}
	}

	switch v := raw.(type) {
	case types.JSONRaw:
		return parseFavCurrenciesBytes(v)
	case []byte:
		return parseFavCurrenciesBytes(v)
	case string:
		trimmed := strings.TrimSpace(v)
		if trimmed == "" || trimmed == "null" {
			return nil
		}
		if strings.HasPrefix(trimmed, `"`) || strings.HasPrefix(trimmed, "{") || strings.HasPrefix(trimmed, "[") {
			if parsed := parseFavCurrenciesBytes([]byte(trimmed)); len(parsed) > 0 {
				return parsed
			}
		}
		add(trimmed)
	case map[string]any:
		for _, key := range []string{"code", "currency", "value", "id", "name"} {
			if s, ok := v[key].(string); ok && strings.TrimSpace(s) != "" {
				add(s)
				break
			}
		}
	case []any:
		for _, item := range v {
			for _, c := range parseFavCurrencies(item) {
				add(c)
			}
		}
	}
	return result
}

func parseFavCurrenciesBytes(b []byte) []string {
	trimmed := strings.TrimSpace(string(b))
	if trimmed == "" || trimmed == "null" {
		return nil
	}
	var decoded any
	if err := json.Unmarshal([]byte(trimmed), &decoded); err == nil {
		return parseFavCurrencies(decoded)
	}
	return []string{strings.ToUpper(trimmed)}
}

func parseFavCurrency(raw any) string {
	currencies := parseFavCurrencies(raw)
	if len(currencies) > 0 {
		return currencies[0]
	}
	return ""
}

func currencyExponent(currency string) int {
	switch strings.ToUpper(strings.TrimSpace(currency)) {
	case "BIF", "CLP", "DJF", "GNF", "ISK", "JPY", "KMF", "KRW", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF":
		return 0
	case "BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND":
		return 3
	default:
		return 2
	}
}

func toMinorUnits(val float64, currency string) int64 {
	switch currencyExponent(currency) {
	case 0:
		return int64(math.Round(val))
	case 3:
		return int64(math.Round(val * 1000))
	default:
		return int64(math.Round(val * 100))
	}
}

func buildMonthlyRRule(months int) string {
	if months <= 1 {
		return "FREQ=MONTHLY"
	}
	if months == 12 {
		return "FREQ=YEARLY"
	}
	return fmt.Sprintf("FREQ=MONTHLY;INTERVAL=%d", months)
}

func computeNextDueDate(startDate types.DateTime, created types.DateTime, months int, now time.Time) types.DateTime {
	todayMidnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	anchor := startDate
	if anchor.IsZero() {
		anchor = created
	}
	if anchor.IsZero() {
		dt, _ := types.ParseDateTime(todayMidnight)
		return dt
	}
	start := anchor.Time().UTC()
	candidate := start
	for step := 1; candidate.Before(todayMidnight); step++ {
		candidate = start.AddDate(0, step*months, 0)
	}
	dt, _ := types.ParseDateTime(candidate)
	return dt
}
