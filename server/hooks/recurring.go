package hooks

import (
	"errors"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"
	validation "github.com/go-ozzo/ozzo-validation/v4"
	"github.com/teambition/rrule-go"
)

type RecurringHooks struct{}

func NewRecurringHooks() *RecurringHooks {
	return &RecurringHooks{}
}

// Register binds recurring plan validation hooks and the daily materialization cron job.
func (h *RecurringHooks) Register(app core.App) {
	app.OnRecordValidate("recurringPlans").BindFunc(func(e *core.RecordEvent) error {
		rruleStr := e.Record.GetString("rrule")
		if rruleStr != "" {
			if _, err := rrule.StrToRRule(rruleStr); err != nil {
				return validation.Errors{
					"rrule": validation.NewError("validation_invalid_rrule", "invalid rrule: "+err.Error()),
				}
			}
		}
		return e.Next()
	})

	app.Cron().MustAdd("process_recurring_plans", "0 0 * * *", func() {
		if _, err := ProcessDueRecurringPlans(app, time.Now().UTC()); err != nil {
			app.Logger().Error("failed to process recurring plans", "error", err)
		}
	})
}

// MaterializeOverrides holds optional field overrides when materializing a recurring plan.
type MaterializeOverrides struct {
	Amount        *int
	Date          *types.DateTime
	AccountAmount *int
}

// NextOccurrence computes the next occurrence strictly after `from` for an RFC 5545 rrule string.
// Returns zero time.Time if there are no further occurrences (e.g. COUNT or UNTIL exhausted).
func NextOccurrence(rruleStr string, from time.Time) (time.Time, error) {
	opt, err := rrule.StrToROption(rruleStr)
	if err != nil {
		return time.Time{}, err
	}
	fromUTC := from.UTC()
	if opt.Dtstart.IsZero() {
		opt.Dtstart = fromUTC
	}
	rule, err := rrule.NewRRule(*opt)
	if err != nil {
		return time.Time{}, err
	}
	return rule.After(fromUTC, false), nil
}

// MaterializeRecurringPlan creates a transaction from `plan` (applying any overrides)
// and advances `plan`'s `nextDueDate` via its `rrule`. If no further occurrence exists,
// the plan is disabled.
func MaterializeRecurringPlan(app core.App, txsCol *core.Collection, plan *core.Record, overrides *MaterializeOverrides) (*core.Record, error) {
	currentDue := plan.GetDateTime("nextDueDate")

	tx := core.NewRecord(txsCol)
	tx.Set("userId", plan.GetString("userId"))
	tx.Set("type", plan.GetString("type"))

	amount := plan.GetInt("amount")
	if overrides != nil && overrides.Amount != nil {
		amount = *overrides.Amount
	}
	tx.Set("amount", amount)
	tx.Set("currency", plan.GetString("currency"))
	tx.Set("accountId", plan.GetString("accountId"))

	if overrides != nil && overrides.AccountAmount != nil {
		tx.Set("accountAmount", *overrides.AccountAmount)
	}

	txDate := currentDue
	if overrides != nil && overrides.Date != nil && !overrides.Date.IsZero() {
		txDate = *overrides.Date
	}
	if txDate.IsZero() {
		txDate = types.NowDateTime()
	}
	tx.Set("date", txDate)

	if catID := plan.GetString("categoryId"); catID != "" {
		tx.Set("categoryId", catID)
	}
	if payeeID := plan.GetString("payeeId"); payeeID != "" {
		tx.Set("payeeId", payeeID)
	}
	if tagIDs := plan.GetStringSlice("tagIds"); len(tagIDs) > 0 {
		tx.Set("tagIds", tagIDs)
	}

	txName := plan.GetString("transactionName")
	if txName == "" {
		txName = plan.GetString("name")
	}
	tx.Set("name", txName)
	tx.Set("description", plan.GetString("transactionDescription"))
	tx.Set("recurringPlanId", plan.Id)

	if err := app.Save(tx); err != nil {
		return nil, err
	}

	anchor := currentDue.Time()
	if anchor.IsZero() {
		anchor = txDate.Time()
	}
	next, err := NextOccurrence(plan.GetString("rrule"), anchor)
	if err != nil {
		return nil, err
	}
	if next.IsZero() {
		plan.Set("enabled", false)
	} else {
		nextDT, err := types.ParseDateTime(next)
		if err != nil {
			return nil, err
		}
		plan.Set("nextDueDate", nextDT)
	}

	if err := app.Save(plan); err != nil {
		return nil, err
	}

	return tx, nil
}

// ProcessDueRecurringPlans materializes all enabled autoCreate recurring plans whose
// nextDueDate falls on or before `now`'s UTC date, returning the number of plans processed.
func ProcessDueRecurringPlans(app core.App, now time.Time) (int, error) {
	nowUTC := now.UTC()
	startOfNextDay := time.Date(nowUTC.Year(), nowUTC.Month(), nowUTC.Day()+1, 0, 0, 0, 0, time.UTC)
	cutoff, err := types.ParseDateTime(startOfNextDay)
	if err != nil {
		return 0, err
	}

	plans, err := app.FindRecordsByFilter(
		"recurringPlans",
		"enabled = true && autoCreate = true && nextDueDate < {:cutoff}",
		"nextDueDate",
		0,
		0,
		dbx.Params{"cutoff": cutoff},
	)
	if err != nil {
		return 0, err
	}

	if len(plans) == 0 {
		return 0, nil
	}

	txsCol, err := app.FindCollectionByNameOrId("transactions")
	if err != nil {
		return 0, err
	}

	count := 0
	var errs []error
	for _, plan := range plans {
		err := app.RunInTransaction(func(txApp core.App) error {
			_, err := MaterializeRecurringPlan(txApp, txsCol, plan, nil)
			return err
		})
		if err != nil {
			app.Logger().Error("failed to process recurring plan", "planId", plan.Id, "error", err)
			errs = append(errs, err)
			continue
		}
		count++
	}

	return count, errors.Join(errs...)
}
