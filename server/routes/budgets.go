package routes

import (
	"math"
	"net/http"
	"slices"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

type BudgetRoutes struct {
	nowFn func() time.Time
}

func NewBudgetRoutes() *BudgetRoutes {
	return &BudgetRoutes{
		nowFn: func() time.Time { return time.Now().UTC() },
	}
}

func (r *BudgetRoutes) Register(se *core.ServeEvent) {
	group := se.Router.Group("/api/budgets")
	group.Bind(apis.RequireAuth())
	group.GET("/progress", r.getProgress)
}

type budgetProgressItem struct {
	BudgetID         string  `json:"budgetId"`
	Name             string  `json:"name"`
	Color            string  `json:"color"`
	Amount           int     `json:"amount"`
	Currency         string  `json:"currency"`
	Period           string  `json:"period"`
	WindowStart      string  `json:"windowStart"`
	WindowEnd        string  `json:"windowEnd"`
	Spent            int     `json:"spent"`
	Remaining        int     `json:"remaining"`
	Percent          float64 `json:"percent"`
	TransactionCount int     `json:"transactionCount"`
}

func (r *BudgetRoutes) getProgress(e *core.RequestEvent) error {
	q := e.Request.URL.Query()
	budgetID := q.Get("budgetId")
	asOfStr := q.Get("asOf")

	asOf := r.nowFn().UTC()
	if asOfStr != "" {
		t, _, err := parseQueryDate(asOfStr)
		if err != nil {
			return apis.NewBadRequestError("Invalid 'asOf' date format.", err)
		}
		asOf = t
	}
	asOfDay := time.Date(asOf.Year(), asOf.Month(), asOf.Day(), 0, 0, 0, 0, time.UTC)

	var budgets []*core.Record
	if budgetID != "" {
		b, err := e.App.FindRecordById("budgets", budgetID)
		if err != nil {
			return apis.NewNotFoundError("Budget not found.", err)
		}
		if b.GetString("userId") != e.Auth.Id {
			return apis.NewForbiddenError("You do not have permission to view this budget.", nil)
		}
		budgets = []*core.Record{b}
	} else {
		var err error
		budgets, err = e.App.FindRecordsByFilter(
			"budgets",
			"userId = {:userId} && enabled = true",
			"name",
			0,
			0,
			dbx.Params{"userId": e.Auth.Id},
		)
		if err != nil {
			return apis.NewInternalServerError("Failed to query budgets.", err)
		}
	}

	accounts, err := loadUserAccountsMap(e.App, e.Auth.Id)
	if err != nil {
		return apis.NewInternalServerError("Failed to query accounts.", err)
	}

	txns, err := e.App.FindRecordsByFilter(
		"transactions",
		"userId = {:userId}",
		"date",
		0,
		0,
		dbx.Params{"userId": e.Auth.Id},
	)
	if err != nil {
		return apis.NewInternalServerError("Failed to query transactions.", err)
	}

	items := make([]budgetProgressItem, 0, len(budgets))
	for _, b := range budgets {
		item := computeBudgetProgress(b, asOfDay, accounts, txns)
		items = append(items, item)
	}

	return e.JSON(http.StatusOK, map[string]any{
		"asOf":  asOfDay.Format("2006-01-02"),
		"items": items,
	})
}

func computeBudgetProgress(
	budget *core.Record,
	asOfDay time.Time,
	accounts map[string]*core.Record,
	txns []*core.Record,
) budgetProgressItem {
	period := budget.GetString("period")
	startDate := budget.GetDateTime("startDate").Time().UTC()
	if startDate.IsZero() {
		startDate = time.Date(asOfDay.Year(), asOfDay.Month(), 1, 0, 0, 0, 0, time.UTC)
	}
	winStart, winEndExcl := computeBudgetWindow(period, startDate, asOfDay)

	budgetCurrency := budget.GetString("currency")
	budgetAmount := budget.GetInt("amount")

	grossExpense := 0
	txCount := 0
	matchedGroupIDs := make(map[string]bool)

	// Pass 1: aggregate matching expenses in window & currency (Option A),
	// recording any transactionGroupIds so reimbursement incomes can net against them.
	for _, txn := range txns {
		if txn.GetString("transferGroupId") != "" {
			continue
		}
		if txn.GetString("type") != "expense" {
			continue
		}

		dt := txn.GetDateTime("date").Time().UTC()
		if dt.IsZero() || dt.Before(winStart) || !dt.Before(winEndExcl) {
			continue
		}

		acc, ok := accounts[txn.GetString("accountId")]
		if !ok || acc.GetString("currency") != budgetCurrency {
			continue
		}

		if !matchesBudgetDimensions(txn, budget) {
			continue
		}

		amt := effectiveAmount(txn, budgetCurrency)
		grossExpense += amt
		txCount++
		if grpID := txn.GetString("transactionGroupId"); grpID != "" {
			matchedGroupIDs[grpID] = true
		}
	}

	// Pass 2: net reimbursement incomes sharing a matched transactionGroupId.
	reimbursements := 0
	if len(matchedGroupIDs) > 0 {
		for _, txn := range txns {
			if txn.GetString("transferGroupId") != "" {
				continue
			}
			if txn.GetString("type") != "income" {
				continue
			}
			grpID := txn.GetString("transactionGroupId")
			if grpID == "" || !matchedGroupIDs[grpID] {
				continue
			}

			dt := txn.GetDateTime("date").Time().UTC()
			if dt.IsZero() || dt.Before(winStart) || !dt.Before(winEndExcl) {
				continue
			}

			acc, ok := accounts[txn.GetString("accountId")]
			if !ok || acc.GetString("currency") != budgetCurrency {
				continue
			}

			reimbursements += effectiveAmount(txn, budgetCurrency)
		}
	}

	spent := grossExpense - reimbursements
	if spent < 0 {
		spent = 0
	}
	remaining := budgetAmount - spent
	percent := 0.0
	if budgetAmount > 0 {
		percent = math.Round((float64(spent)/float64(budgetAmount))*10000) / 100
	}

	return budgetProgressItem{
		BudgetID:         budget.Id,
		Name:             budget.GetString("name"),
		Color:            budget.GetString("color"),
		Amount:           budgetAmount,
		Currency:         budgetCurrency,
		Period:           period,
		WindowStart:      winStart.Format("2006-01-02"),
		WindowEnd:        winEndExcl.AddDate(0, 0, -1).Format("2006-01-02"),
		Spent:            spent,
		Remaining:        remaining,
		Percent:          percent,
		TransactionCount: txCount,
	}
}

func matchesBudgetDimensions(txn *core.Record, budget *core.Record) bool {
	if catIDs := budget.GetStringSlice("categoryIds"); len(catIDs) > 0 {
		if !slices.Contains(catIDs, txn.GetString("categoryId")) {
			return false
		}
	}
	if payeeIDs := budget.GetStringSlice("payeeIds"); len(payeeIDs) > 0 {
		if !slices.Contains(payeeIDs, txn.GetString("payeeId")) {
			return false
		}
	}
	if accIDs := budget.GetStringSlice("accountIds"); len(accIDs) > 0 {
		if !slices.Contains(accIDs, txn.GetString("accountId")) {
			return false
		}
	}
	if tagIDs := budget.GetStringSlice("tagIds"); len(tagIDs) > 0 {
		txnTags := txn.GetStringSlice("tagIds")
		matched := false
		for _, t := range txnTags {
			if slices.Contains(tagIDs, t) {
				matched = true
				break
			}
		}
		if !matched {
			return false
		}
	}
	return true
}

func computeBudgetWindow(period string, startDate, asOfDay time.Time) (time.Time, time.Time) {
	anchor := time.Date(startDate.Year(), startDate.Month(), startDate.Day(), 0, 0, 0, 0, time.UTC)

	switch period {
	case "weekly":
		days := int(asOfDay.Sub(anchor) / (24 * time.Hour))
		var k int
		if days >= 0 {
			k = days / 7
		} else {
			k = (days - 6) / 7
		}
		winStart := anchor.AddDate(0, 0, k*7)
		return winStart, winStart.AddDate(0, 0, 7)

	case "yearly":
		cand := clampedDate(asOfDay.Year(), anchor.Month(), anchor.Day())
		var winStart time.Time
		if asOfDay.Before(cand) {
			winStart = clampedDate(asOfDay.Year()-1, anchor.Month(), anchor.Day())
		} else {
			winStart = cand
		}
		winEnd := clampedDate(winStart.Year()+1, anchor.Month(), anchor.Day())
		return winStart, winEnd

	default: // "monthly"
		cand := clampedDate(asOfDay.Year(), asOfDay.Month(), anchor.Day())
		var winStart time.Time
		if asOfDay.Before(cand) {
			y, m := addMonths(asOfDay.Year(), asOfDay.Month(), -1)
			winStart = clampedDate(y, m, anchor.Day())
		} else {
			winStart = cand
		}
		ny, nm := addMonths(winStart.Year(), winStart.Month(), 1)
		winEnd := clampedDate(ny, nm, anchor.Day())
		return winStart, winEnd
	}
}

func daysInMonth(year int, month time.Month) int {
	return time.Date(year, month+1, 0, 0, 0, 0, 0, time.UTC).Day()
}

func clampedDate(year int, month time.Month, day int) time.Time {
	maxDay := daysInMonth(year, month)
	if day > maxDay {
		day = maxDay
	}
	return time.Date(year, month, day, 0, 0, 0, 0, time.UTC)
}

func addMonths(year int, month time.Month, delta int) (int, time.Month) {
	total := (year * 12) + int(month-1) + delta
	newYear := total / 12
	newMonth := time.Month((total%12)+12)%12 + 1
	if total < 0 && total%12 != 0 {
		newYear--
	}
	return newYear, newMonth
}
