package hooks

import (
	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	validation "github.com/go-ozzo/ozzo-validation/v4"
)

type TransactionHooks struct{}

func NewTransactionHooks() *TransactionHooks {
	return &TransactionHooks{}
}

// Register binds transaction validation hooks to the app.
func (h *TransactionHooks) Register(app core.App) {
	app.OnRecordValidate("transactions").BindFunc(func(e *core.RecordEvent) error {
		transferGroupID := e.Record.GetString("transferGroupId")
		transactionGroupID := e.Record.GetString("transactionGroupId")

		if transferGroupID != "" {
			if transactionGroupID != "" {
				return validation.Errors{
					"transactionGroupId": validation.NewError(
						"validation_conflicting_group",
						"transactionGroupId cannot be set when transferGroupId is set",
					),
				}
			}

			count, err := e.App.CountRecords(
				"transactions",
				dbx.NewExp(
					"transferGroupId = {:tgid} AND id != {:id}",
					dbx.Params{
						"tgid": transferGroupID,
						"id":   e.Record.Id,
					},
				),
			)
			if err != nil {
				return err
			}
			if count > 1 {
				return validation.Errors{
					"transferGroupId": validation.NewError(
						"validation_transfer_group_full",
						"transferGroupId can have at most 2 transactions",
					),
				}
			}
		}

		if accountID := e.Record.GetString("accountId"); accountID != "" {
			account, err := e.App.FindRecordById("accounts", accountID)
			if err != nil {
				return validation.Errors{
					"accountId": validation.NewError("validation_invalid_account", "account not found"),
				}
			}
			if e.Record.GetString("currency") != account.GetString("currency") && e.Record.GetInt("accountAmount") <= 0 {
				return validation.Errors{
					"accountAmount": validation.NewError(
						"validation_account_amount_required",
						"accountAmount must be > 0 when transaction currency differs from account currency",
					),
				}
			}
		}

		return e.Next()
	})
}
