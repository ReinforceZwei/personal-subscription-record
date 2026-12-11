package main

import (
	"fmt"
	"log"
	"mime"
	"net/http"
	"os"

	"ganigeorgiev.com/pocketbase/pocketbase"
	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/plugins/migratecmd"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/hook"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/osutils"
	"github.com/joho/godotenv"

	"github.com/ReinforceZwei/personal-subscription-record/server/config"
	"github.com/ReinforceZwei/personal-subscription-record/server/hooks"
	_ "github.com/ReinforceZwei/personal-subscription-record/server/migrations"
	"github.com/ReinforceZwei/personal-subscription-record/server/routes"
)

func init() {
	// Register .webmanifest MIME type so the static file server returns
	// application/manifest+json instead of text/plain.
	mime.AddExtensionType(".webmanifest", "application/manifest+json")
}

var (
	version = "dev"
	commit  = "unknown"
	date    = "unknown"
)

func main() {
	isGoRun := osutils.IsProbablyGoRun()
	_ = godotenv.Load()
	cfg := config.Load()

	app := pocketbase.New()

	app.RootCmd.Version = fmt.Sprintf("%s (commit: %s, built: %s)", version, commit, date)
	app.RootCmd.SetVersionTemplate("{{.Name}} version {{.Version}}\n")

	migratecmd.MustRegister(app, app.RootCmd, migratecmd.Config{
		// Only auto migrate when running from go run
		Automigrate: isGoRun,
	})

	usersHooks := hooks.NewUsersHooks(cfg.DisableRegister)
	usersHooks.Register(app)

	recurringHooks := hooks.NewRecurringHooks()
	recurringHooks.Register(app)

	transactionHooks := hooks.NewTransactionHooks()
	transactionHooks.Register(app)

	versionRoutes := routes.NewVersionRoutes(version, commit, date)
	recurringRoutes := routes.NewRecurringRoutes()
	analyticsRoutes := routes.NewAnalyticsRoutes()
	budgetRoutes := routes.NewBudgetRoutes()
	payeeRoutes := routes.NewPayeeRoutes()

	app.OnServe().BindFunc(func(se *core.ServeEvent) error {
		log.Printf("personal-subscription-record server version %s (commit %s, built %s)\n", version, commit, date)
		versionRoutes.Register(se)
		recurringRoutes.Register(se)
		analyticsRoutes.Register(se)
		budgetRoutes.Register(se)
		payeeRoutes.Register(se)
		return se.Next()
	})

	// Serve static files from pb_public (replicates the behaviour of the
	// official PocketBase binary, which ships this handler at priority 999).
	app.OnServe().Bind(&hook.Handler[*core.ServeEvent]{
		Func: func(e *core.ServeEvent) error {
			if !e.Router.HasRoute(http.MethodGet, "/{path...}") {
				e.Router.GET("/{path...}", apis.Static(os.DirFS("./pb_public"), true))
			}
			return e.Next()
		},
		Priority: 999,
	})

	if err := app.Start(); err != nil {
		log.Fatal(err)
	}
}
