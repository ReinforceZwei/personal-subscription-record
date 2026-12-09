package routes

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"

	"github.com/ReinforceZwei/personal-subscription-record/server/hooks"
)

type RecurringRoutes struct {
	nowFn func() time.Time
}

func NewRecurringRoutes() *RecurringRoutes {
	return &RecurringRoutes{
		nowFn: func() time.Time { return time.Now().UTC() },
	}
}

func (r *RecurringRoutes) Register(se *core.ServeEvent) {
	group := se.Router.Group("/api/recurring")
	group.Bind(apis.RequireAuth())
	group.GET("/reminders", r.getReminders)
	group.POST("/{id}/confirm", r.confirmPlan)
}

func (r *RecurringRoutes) getReminders(e *core.RequestEvent) error {
	plans, err := e.App.FindRecordsByFilter(
		"recurringPlans",
		"userId = {:userId} && enabled = true && autoCreate = false",
		"nextDueDate",
		0,
		0,
		dbx.Params{"userId": e.Auth.Id},
	)
	if err != nil {
		return apis.NewInternalServerError("Failed to query recurring plans.", err)
	}

	nowUTC := r.nowFn().UTC()
	reminders := make([]*core.Record, 0)
	for _, plan := range plans {
		nextDue := plan.GetDateTime("nextDueDate").Time().UTC()
		if nextDue.IsZero() {
			continue
		}
		remindBefore := plan.GetInt("remindBefore")
		if remindBefore < 0 {
			remindBefore = 0
		}
		cutoff := time.Date(nowUTC.Year(), nowUTC.Month(), nowUTC.Day()+remindBefore+1, 0, 0, 0, 0, time.UTC)
		if nextDue.Before(cutoff) {
			reminders = append(reminders, plan)
		}
	}

	return e.JSON(http.StatusOK, map[string]any{
		"items": reminders,
	})
}

type confirmRecurringRequest struct {
	Amount        *int    `json:"amount"`
	Date          *string `json:"date"`
	AccountAmount *int    `json:"accountAmount"`
}

func (r *RecurringRoutes) confirmPlan(e *core.RequestEvent) error {
	id := e.Request.PathValue("id")
	plan, err := e.App.FindRecordById("recurringPlans", id)
	if err != nil {
		return apis.NewNotFoundError("Recurring plan not found.", err)
	}

	if plan.GetString("userId") != e.Auth.Id {
		return apis.NewForbiddenError("You do not have permission to confirm this recurring plan.", nil)
	}

	var req confirmRecurringRequest
	if err := json.NewDecoder(e.Request.Body).Decode(&req); err != nil && !errors.Is(err, io.EOF) {
		return apis.NewBadRequestError("Invalid request body.", err)
	}

	var overrides hooks.MaterializeOverrides
	if req.Amount != nil {
		if *req.Amount <= 0 {
			return apis.NewBadRequestError("amount must be greater than 0.", nil)
		}
		overrides.Amount = req.Amount
	}
	if req.AccountAmount != nil {
		if *req.AccountAmount <= 0 {
			return apis.NewBadRequestError("accountAmount must be greater than 0.", nil)
		}
		overrides.AccountAmount = req.AccountAmount
	}
	if req.Date != nil && *req.Date != "" {
		dt, err := parseOverrideDate(*req.Date)
		if err != nil {
			return apis.NewBadRequestError("Invalid date format.", err)
		}
		overrides.Date = &dt
	}

	txsCol, err := e.App.FindCollectionByNameOrId("transactions")
	if err != nil {
		return apis.NewInternalServerError("Transactions collection not found.", err)
	}

	var tx *core.Record
	err = e.App.RunInTransaction(func(txApp core.App) error {
		var matErr error
		tx, matErr = hooks.MaterializeRecurringPlan(txApp, txsCol, plan, &overrides)
		return matErr
	})
	if err != nil {
		return apis.NewInternalServerError("Failed to confirm recurring plan.", err)
	}

	return e.JSON(http.StatusOK, map[string]any{
		"transaction": tx,
		"plan":        plan,
	})
}

func parseOverrideDate(s string) (types.DateTime, error) {
	if t, err := time.Parse(time.RFC3339, s); err == nil {
		return types.ParseDateTime(t.UTC())
	}
	if t, err := time.Parse("2006-01-02", s); err == nil {
		return types.ParseDateTime(t.UTC())
	}
	dt, err := types.ParseDateTime(s)
	if err != nil {
		return types.DateTime{}, err
	}
	if dt.IsZero() {
		return types.DateTime{}, errors.New("empty date")
	}
	return dt, nil
}
