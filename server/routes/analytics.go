package routes

import (
	"errors"
	"net/http"
	"slices"
	"sort"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

type AnalyticsRoutes struct{}

func NewAnalyticsRoutes() *AnalyticsRoutes {
	return &AnalyticsRoutes{}
}

func (r *AnalyticsRoutes) Register(se *core.ServeEvent) {
	group := se.Router.Group("/api/analytics")
	group.Bind(apis.RequireAuth())
	group.GET("/summary", r.getSummary)
	group.GET("/by-month", r.getByMonth)
	group.GET("/by-category", r.getByCategory)
}

type analyticsFilter struct {
	fromStr    string
	toStr      string
	hasFrom    bool
	fromTime   time.Time
	hasTo      bool
	toExclTime time.Time
	accountID  string
	categoryID string
	tagID      string
	payeeID    string
	currency   string
}

func parseAnalyticsFilter(e *core.RequestEvent) (analyticsFilter, error) {
	q := e.Request.URL.Query()
	f := analyticsFilter{
		fromStr:    q.Get("from"),
		toStr:      q.Get("to"),
		accountID:  q.Get("accountId"),
		categoryID: q.Get("categoryId"),
		tagID:      q.Get("tagId"),
		payeeID:    q.Get("payeeId"),
		currency:   q.Get("currency"),
	}

	if f.fromStr != "" {
		t, _, err := parseQueryDate(f.fromStr)
		if err != nil {
			return f, apis.NewBadRequestError("Invalid 'from' date format.", err)
		}
		f.hasFrom = true
		f.fromTime = t
	}

	if f.toStr != "" {
		t, dateOnly, err := parseQueryDate(f.toStr)
		if err != nil {
			return f, apis.NewBadRequestError("Invalid 'to' date format.", err)
		}
		f.hasTo = true
		if dateOnly {
			f.toExclTime = time.Date(t.Year(), t.Month(), t.Day()+1, 0, 0, 0, 0, time.UTC)
		} else {
			f.toExclTime = t.Add(time.Nanosecond)
		}
	}

	return f, nil
}

func parseQueryDate(s string) (time.Time, bool, error) {
	if t, err := time.Parse("2006-01-02", s); err == nil {
		return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC), true, nil
	}
	if t, err := time.Parse(time.RFC3339, s); err == nil {
		return t.UTC(), false, nil
	}
	return time.Time{}, false, errors.New("expected YYYY-MM-DD or RFC3339")
}

func loadUserAccountsMap(app core.App, userID string) (map[string]*core.Record, error) {
	accounts, err := app.FindRecordsByFilter(
		"accounts",
		"userId = {:userId}",
		"",
		0,
		0,
		dbx.Params{"userId": userID},
	)
	if err != nil {
		return nil, err
	}
	m := make(map[string]*core.Record, len(accounts))
	for _, acc := range accounts {
		m[acc.Id] = acc
	}
	return m, nil
}

func loadUserCategoriesMap(app core.App, userID string) (map[string]*core.Record, error) {
	cats, err := app.FindRecordsByFilter(
		"categories",
		"userId = {:userId}",
		"",
		0,
		0,
		dbx.Params{"userId": userID},
	)
	if err != nil {
		return nil, err
	}
	m := make(map[string]*core.Record, len(cats))
	for _, c := range cats {
		m[c.Id] = c
	}
	return m, nil
}

func effectiveAmount(txn *core.Record, accountCurrency string) int {
	if txn.GetString("currency") != accountCurrency {
		return txn.GetInt("accountAmount")
	}
	return txn.GetInt("amount")
}

type filteredTxn struct {
	record          *core.Record
	accountCurrency string
	amount          int
	dateUTC         time.Time
}

func (r *AnalyticsRoutes) loadFilteredTransactions(e *core.RequestEvent, f analyticsFilter, accounts map[string]*core.Record) ([]filteredTxn, error) {
	txns, err := e.App.FindRecordsByFilter(
		"transactions",
		"userId = {:userId}",
		"date",
		0,
		0,
		dbx.Params{"userId": e.Auth.Id},
	)
	if err != nil {
		return nil, err
	}

	out := make([]filteredTxn, 0, len(txns))
	for _, txn := range txns {
		if txn.GetString("transferGroupId") != "" {
			continue
		}

		accID := txn.GetString("accountId")
		acc, ok := accounts[accID]
		if !ok {
			continue
		}
		accCurrency := acc.GetString("currency")

		if f.accountID != "" && accID != f.accountID {
			continue
		}
		if f.currency != "" && accCurrency != f.currency {
			continue
		}
		if f.categoryID != "" && txn.GetString("categoryId") != f.categoryID {
			continue
		}
		if f.payeeID != "" && txn.GetString("payeeId") != f.payeeID {
			continue
		}
		if f.tagID != "" && !slices.Contains(txn.GetStringSlice("tagIds"), f.tagID) {
			continue
		}

		dt := txn.GetDateTime("date").Time().UTC()
		if dt.IsZero() {
			continue
		}
		if f.hasFrom && dt.Before(f.fromTime) {
			continue
		}
		if f.hasTo && !dt.Before(f.toExclTime) {
			continue
		}

		out = append(out, filteredTxn{
			record:          txn,
			accountCurrency: accCurrency,
			amount:          effectiveAmount(txn, accCurrency),
			dateUTC:         dt,
		})
	}
	return out, nil
}

type currencyTotals struct {
	Currency string `json:"currency"`
	Income   int    `json:"income"`
	Expense  int    `json:"expense"`
	Net      int    `json:"net"`
	Count    int    `json:"count"`
}

func (r *AnalyticsRoutes) getSummary(e *core.RequestEvent) error {
	f, err := parseAnalyticsFilter(e)
	if err != nil {
		return err
	}

	accounts, err := loadUserAccountsMap(e.App, e.Auth.Id)
	if err != nil {
		return apis.NewInternalServerError("Failed to query accounts.", err)
	}

	txns, err := r.loadFilteredTransactions(e, f, accounts)
	if err != nil {
		return apis.NewInternalServerError("Failed to query transactions.", err)
	}

	byCurr := make(map[string]*currencyTotals)
	for _, item := range txns {
		agg, exists := byCurr[item.accountCurrency]
		if !exists {
			agg = &currencyTotals{Currency: item.accountCurrency}
			byCurr[item.accountCurrency] = agg
		}
		switch item.record.GetString("type") {
		case "income":
			agg.Income += item.amount
		case "expense":
			agg.Expense += item.amount
		}
		agg.Net = agg.Income - agg.Expense
		agg.Count++
	}

	result := make([]currencyTotals, 0, len(byCurr))
	for _, agg := range byCurr {
		result = append(result, *agg)
	}
	sort.Slice(result, func(i, j int) bool {
		return result[i].Currency < result[j].Currency
	})

	return e.JSON(http.StatusOK, map[string]any{
		"from":       f.fromStr,
		"to":         f.toStr,
		"byCurrency": result,
	})
}

type monthTotals struct {
	Month    string `json:"month"`
	Currency string `json:"currency"`
	Income   int    `json:"income"`
	Expense  int    `json:"expense"`
	Net      int    `json:"net"`
	Count    int    `json:"count"`
}

func (r *AnalyticsRoutes) getByMonth(e *core.RequestEvent) error {
	f, err := parseAnalyticsFilter(e)
	if err != nil {
		return err
	}

	accounts, err := loadUserAccountsMap(e.App, e.Auth.Id)
	if err != nil {
		return apis.NewInternalServerError("Failed to query accounts.", err)
	}

	txns, err := r.loadFilteredTransactions(e, f, accounts)
	if err != nil {
		return apis.NewInternalServerError("Failed to query transactions.", err)
	}

	type key struct {
		month    string
		currency string
	}
	buckets := make(map[key]*monthTotals)
	for _, item := range txns {
		m := item.dateUTC.Format("2006-01")
		k := key{month: m, currency: item.accountCurrency}
		agg, exists := buckets[k]
		if !exists {
			agg = &monthTotals{Month: m, Currency: item.accountCurrency}
			buckets[k] = agg
		}
		switch item.record.GetString("type") {
		case "income":
			agg.Income += item.amount
		case "expense":
			agg.Expense += item.amount
		}
		agg.Net = agg.Income - agg.Expense
		agg.Count++
	}

	items := make([]monthTotals, 0, len(buckets))
	for _, agg := range buckets {
		items = append(items, *agg)
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].Month != items[j].Month {
			return items[i].Month < items[j].Month
		}
		return items[i].Currency < items[j].Currency
	})

	return e.JSON(http.StatusOK, map[string]any{
		"from":  f.fromStr,
		"to":    f.toStr,
		"items": items,
	})
}

type categoryTotals struct {
	CategoryID   string `json:"categoryId"`
	CategoryName string `json:"categoryName"`
	Color        string `json:"color"`
	Icon         string `json:"icon"`
	Currency     string `json:"currency"`
	Income       int    `json:"income"`
	Expense      int    `json:"expense"`
	Net          int    `json:"net"`
	Count        int    `json:"count"`
}

func (r *AnalyticsRoutes) getByCategory(e *core.RequestEvent) error {
	f, err := parseAnalyticsFilter(e)
	if err != nil {
		return err
	}

	accounts, err := loadUserAccountsMap(e.App, e.Auth.Id)
	if err != nil {
		return apis.NewInternalServerError("Failed to query accounts.", err)
	}
	categories, err := loadUserCategoriesMap(e.App, e.Auth.Id)
	if err != nil {
		return apis.NewInternalServerError("Failed to query categories.", err)
	}

	txns, err := r.loadFilteredTransactions(e, f, accounts)
	if err != nil {
		return apis.NewInternalServerError("Failed to query transactions.", err)
	}

	type key struct {
		categoryID string
		currency   string
	}
	buckets := make(map[key]*categoryTotals)
	for _, item := range txns {
		catID := item.record.GetString("categoryId")
		k := key{categoryID: catID, currency: item.accountCurrency}
		agg, exists := buckets[k]
		if !exists {
			agg = &categoryTotals{
				CategoryID: catID,
				Currency:   item.accountCurrency,
			}
			if cat, ok := categories[catID]; ok {
				agg.CategoryName = cat.GetString("name")
				agg.Color = cat.GetString("color")
				agg.Icon = cat.GetString("icon")
			}
			buckets[k] = agg
		}
		switch item.record.GetString("type") {
		case "income":
			agg.Income += item.amount
		case "expense":
			agg.Expense += item.amount
		}
		agg.Net = agg.Income - agg.Expense
		agg.Count++
	}

	items := make([]categoryTotals, 0, len(buckets))
	for _, agg := range buckets {
		items = append(items, *agg)
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].Currency != items[j].Currency {
			return items[i].Currency < items[j].Currency
		}
		if items[i].Expense != items[j].Expense {
			return items[i].Expense > items[j].Expense
		}
		return items[i].CategoryID < items[j].CategoryID
	})

	return e.JSON(http.StatusOK, map[string]any{
		"from":  f.fromStr,
		"to":    f.toStr,
		"items": items,
	})
}
