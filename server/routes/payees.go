package routes

import (
	"net/http"
	"sort"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

type PayeeRoutes struct{}

func NewPayeeRoutes() *PayeeRoutes {
	return &PayeeRoutes{}
}

func (r *PayeeRoutes) Register(se *core.ServeEvent) {
	group := se.Router.Group("/api/payees")
	group.Bind(apis.RequireAuth())
	group.GET("/suggestions", r.getSuggestions)
}

type payeeSuggestionItem struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Count       int    `json:"count"`
	LastUsed    string `json:"lastUsed"`
}

type payeeUsageStats struct {
	count    int
	lastUsed time.Time
}

func (r *PayeeRoutes) getSuggestions(e *core.RequestEvent) error {
	categoryID := e.Request.URL.Query().Get("categoryId")

	payees, err := e.App.FindRecordsByFilter(
		"payees",
		"userId = {:userId} && enabled = true",
		"name",
		0,
		0,
		dbx.Params{"userId": e.Auth.Id},
	)
	if err != nil {
		return apis.NewInternalServerError("Failed to query payees.", err)
	}

	txnFilter := "userId = {:userId} && payeeId != ''"
	txnParams := dbx.Params{"userId": e.Auth.Id}
	if categoryID != "" {
		txnFilter += " && categoryId = {:categoryId}"
		txnParams["categoryId"] = categoryID
	}

	txns, err := e.App.FindRecordsByFilter(
		"transactions",
		txnFilter,
		"",
		0,
		0,
		txnParams,
	)
	if err != nil {
		return apis.NewInternalServerError("Failed to query transactions.", err)
	}

	statsByPayee := make(map[string]*payeeUsageStats)
	for _, txn := range txns {
		payeeID := txn.GetString("payeeId")
		if payeeID == "" {
			continue
		}
		st, ok := statsByPayee[payeeID]
		if !ok {
			st = &payeeUsageStats{}
			statsByPayee[payeeID] = st
		}
		st.count++
		dt := txn.GetDateTime("date").Time().UTC()
		if !dt.IsZero() && (st.lastUsed.IsZero() || dt.After(st.lastUsed)) {
			st.lastUsed = dt
		}
	}

	type sortablePayee struct {
		item     payeeSuggestionItem
		lastUsed time.Time
	}

	sortable := make([]sortablePayee, 0, len(payees))
	for _, p := range payees {
		st := statsByPayee[p.Id]
		if categoryID != "" && (st == nil || st.count == 0) {
			continue
		}

		count := 0
		var lastUsedTime time.Time
		lastUsedStr := ""
		if st != nil {
			count = st.count
			lastUsedTime = st.lastUsed
			if !lastUsedTime.IsZero() {
				lastUsedStr = lastUsedTime.Format(time.RFC3339)
			}
		}

		sortable = append(sortable, sortablePayee{
			item: payeeSuggestionItem{
				ID:          p.Id,
				Name:        p.GetString("name"),
				Description: p.GetString("description"),
				Count:       count,
				LastUsed:    lastUsedStr,
			},
			lastUsed: lastUsedTime,
		})
	}

	sort.Slice(sortable, func(i, j int) bool {
		a, b := sortable[i], sortable[j]
		if a.item.Count != b.item.Count {
			return a.item.Count > b.item.Count
		}
		if !a.lastUsed.Equal(b.lastUsed) {
			return a.lastUsed.After(b.lastUsed)
		}
		return a.item.Name < b.item.Name
	})

	items := make([]payeeSuggestionItem, len(sortable))
	for i, s := range sortable {
		items[i] = s.item
	}

	return e.JSON(http.StatusOK, map[string]any{
		"items": items,
	})
}
