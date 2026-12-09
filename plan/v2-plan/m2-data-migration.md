# Data migration (M2)

## Overview & Retention Strategy

1. **Drop v1 views (in M1):** `spentRecordNames`, `spentSumByMonth`, and `spentSumByTypeMonth` are dropped before creating v2 collections. They are replaced by server-side analytics/budget endpoints in v2.
2. **Retain v1 base collections as `v1_<name>`:** During M1, existing v1 base collections (`paymentMethods`, `spentTypes`, `spentRecords`, `subscriptionPlans`, `spentPresets`, `userSettings`, `budgetHistory`) are renamed to `v1_<name>` (no-op on a fresh DB). M2 reads from `v1_*` inside a single database transaction and populates the v2 collections.
3. **Idempotency:** M2 skips cleanly when `v1_*` collections do not exist (fresh DB) or when v2 collections already contain migrated records.
4. **Cleanup:** `v1_*` collections are kept intact after M2 for verification and rollback, and are only dropped in a later cleanup migration after production verification.

---

## Minor-Units & Currency Conversion

v2 stores all monetary amounts as `int64` minor units (see `m0-domain-model.md` §2).

- **Default (2-decimal currencies, e.g. USD, TWD, EUR):**
  ```go
  int64(math.Round(val * 100))
  ```
- **Currency-exponent check:** Before converting, inspect `v1_userSettings.fav_currency` (and verify against real `pb_data/data.db` before running on production):
  - 0-decimal currencies (e.g. `JPY`, `KRW`): multiplier `1` (`int64(math.Round(val))`)
  - 2-decimal currencies (default): multiplier `100` (`int64(math.Round(val * 100))`)
  - 3-decimal currencies (e.g. `KWD`, `BHD`): multiplier `1000` (`int64(math.Round(val * 1000))`)

---

## v1 → v2 Collection & Field Mapping

Verified against `server/migrations/1787011200_import_collections_snapshot.go`.

### 1. `v1_userSettings` → `userSettings`

| v1 field           | v2 field    | Notes                                                                 |
| ------------------ | ----------- | --------------------------------------------------------------------- |
| `owned_by`         | `userId`    | Relation to `users`                                                   |
| `color_mode`       | `colorMode` | `"light"` / `"dark"` / `"system"` (default `"light"` if empty or unrecognized) |
| `fav_currency`     | —           | Used during M2 to determine user's default account/budget currency (defaults to `"HKD"` if empty/null) |
| `budget_per_month` | —           | Optional: if `> 0`, can seed an all-categories `budgets` row          |
| `default_page`     | —           | Frontend preference; deferred to M3 client design                     |

### 2. `v1_paymentMethods` → `accounts`

| v1 field   | v2 field      | Notes                                                                 |
| ---------- | ------------- | --------------------------------------------------------------------- |
| `id`       | `id`          | Preserved (or mapped via `v1Id -> v2Id`)                              |
| `owned_by` | `userId`      | Relation to `users`                                                   |
| `name`     | `name`        | Account display name                                                  |
| —          | `description` | Empty string                                                          |
| —          | `currency`    | Derived from user's `v1_userSettings.fav_currency` (or fallback code) |
| `icon`     | `icon`        |                                                                       |
| `color`    | `color`       |                                                                       |
| `enabled`  | `enabled`     | Soft-delete flag                                                      |

### 3. `v1_spentTypes` → `categories`

| v1 field           | v2 field      | Notes                                                 |
| ------------------ | ------------- | ----------------------------------------------------- |
| `id`               | `id`          | Preserved (or mapped via `v1Id -> v2Id`)              |
| `owned_by`         | `userId`      | Relation to `users`                                   |
| `name`             | `name`        |                                                       |
| —                  | `description` | Empty string                                          |
| `color`            | `color`       |                                                       |
| `icon`             | `icon`        |                                                       |
| `weight`           | `weight`      |                                                       |
| `enabled`          | `enabled`     | Soft-delete flag                                      |
| `budget_per_month` | —             | Migrated to `budgets` when `> 0` (see §4)             |
| `default_payment`  | —             | Dropped in v2 (handled via `templates` quick-create)  |

### 4. `v1_spentTypes` (`budget_per_month > 0`) → `budgets`

| v1 source                    | v2 field      | Notes                                                         |
| ---------------------------- | ------------- | ------------------------------------------------------------- |
| `spentTypes.owned_by`        | `userId`      | Relation to `users`                                           |
| `spentTypes.name`            | `name`        | Budget display name                                           |
| `spentTypes.budget_per_month`| `amount`      | `minorUnits(budget_per_month, currency)`                      |
| `userSettings.fav_currency`  | `currency`    | User's default currency                                       |
| —                            | `period`      | `"monthly"`                                                   |
| —                            | `startDate`   | 1st of the month (e.g. `YYYY-MM-01 00:00:00.000Z`)            |
| `spentTypes.id`              | `categoryIds` | `[categoryId]` (mapped `categories` ID)                       |
| —                            | `tagIds`      | `[]`                                                          |
| —                            | `payeeIds`    | `[]`                                                          |
| —                            | `accountIds`  | `[]`                                                          |
| `spentTypes.enabled`         | `enabled`     |                                                               |

- `v1_budgetHistory` is retained in `v1_budgetHistory` for historical reference and not migrated into active `budgets` rules.

### 5. `v1_spentRecords` (distinct names) → `payees`

Replaces the dropped `spentRecordNames` view. Distinct `(owned_by, name)` pairs are extracted from `v1_spentRecords` and deduplicated per user to satisfy the unique index on `payees(userId, name)`.

| v1 source               | v2 field      | Notes                       |
| ----------------------- | ------------- | --------------------------- |
| `spentRecords.owned_by` | `userId`      | Relation to `users`         |
| `spentRecords.name`     | `name`        | Deduplicated per user       |
| —                       | `description` | Empty string                |
| —                       | `enabled`     | `true`                      |

### 6. `v1_spentRecords` → `transactions`

| v1 field      | v2 field             | Notes                                                      |
| ------------- | -------------------- | ---------------------------------------------------------- |
| `id`          | `id`                 | Preserved                                                  |
| `owned_by`    | `userId`             | Relation to `users`                                        |
| —             | `type`               | `"expense"`                                                |
| `price`       | `amount`             | `minorUnits(price, currency)` (`0` is allowed: `Required: false, Min: 0`) |
| —             | `currency`           | Account's `currency`                                       |
| `payment`     | `accountId`          | Mapped `accounts` ID (empty/missing falls back to user's first enabled account, or creates `"Default / Legacy"`) |
| —             | `accountAmount`      | `0` / empty (same currency as account)                     |
| `created`     | `date`               | Copied to editable `date` field                            |
| `type`        | `categoryId`         | Mapped `categories` ID                                     |
| `name`        | `payeeId`            | Matched `payees` ID for `(owned_by, name)`                 |
| `name`        | `name`               |                                                            |
| `description` | `description`        |                                                            |
| —             | `transferGroupId`    | Empty                                                      |
| —             | `transactionGroupId` | Empty                                                      |
| —             | `recurringPlanId`    | Empty                                                      |
| —             | `attachments`        | Empty                                                      |
| —             | `tagIds`             | `[]`                                                       |

### 7. `v1_spentPresets` → `templates`

| v1 field      | v2 field                 | Notes                                              |
| ------------- | ------------------------ | -------------------------------------------------- |
| `id`          | `id`                     | Preserved                                          |
| `owned_by`    | `userId`                 | Relation to `users`                                |
| `name`        | `name`                   | Template button label                              |
| `name`        | `transactionName`        | Prefill transaction `name`                         |
| `description` | `transactionDescription` | Prefill transaction `description`                  |
| —             | `type`                   | `"expense"`                                        |
| `price`       | `amount`                 | `minorUnits(price, currency)` (if `price > 0`)     |
| —             | `currency`               | Account's `currency` (or user default if unset)    |
| `payment`     | `accountId`              | Mapped `accounts` ID                               |
| `type`        | `categoryId`             | Mapped `categories` ID                             |
| `name`        | `payeeId`                | Matched `payees` ID if present, else empty         |
| —             | `tagIds`                 | `[]`                                               |
| `weight`      | `weight`                 |                                                    |
| —             | `enabled`                | `true`                                             |

### 8. `v1_subscriptionPlans` → `recurringPlans`

| v1 field             | v2 field                 | Notes                                                                                   |
| -------------------- | ------------------------ | --------------------------------------------------------------------------------------- |
| `id`                 | `id`                     | Preserved                                                                               |
| `owned_by`           | `userId`                 | Relation to `users`                                                                     |
| `name`               | `name`                   |                                                                                         |
| `description`        | `description`            |                                                                                         |
| `name`               | `transactionName`        |                                                                                         |
| `description`        | `transactionDescription` |                                                                                         |
| —                    | `type`                   | `"expense"`                                                                             |
| `price`              | `amount`                 | `minorUnits(price, currency)`                                                           |
| —                    | `currency`               | Account's `currency` (or user default if unset)                                         |
| `payment`            | `accountId`              | Mapped `accounts` ID (empty/missing falls back to user's first enabled account, or creates `"Default / Legacy"`) |
| —                    | `categoryId`             | Fallback category per user (v1 `subscriptionPlans` has no `type` field; e.g. create/find `"Subscriptions"` or first enabled category) |
| `name`               | `payeeId`                | Matched `payees` ID if present, else empty                                              |
| —                    | `tagIds`                 | `[]`                                                                                    |
| `renew_period_month` | `rrule`                  | RFC 5545 string derived from `renew_period_month` (e.g. `1` → `FREQ=MONTHLY`, `12` → `FREQ=YEARLY`, `24` → `FREQ=MONTHLY;INTERVAL=24`, `N` → `FREQ=MONTHLY;INTERVAL=N`) |
| `start_date`, `created` | `nextDueDate`         | Computed by advancing `rrule` from `start_date` (or `created` if `start_date` is empty) to next occurrence `>=` migration date |
| —                    | `autoCreate`             | `false` (safe default: surface as reminder until user opts in)                          |
| —                    | `remindBefore`           | `0`                                                                                     |
| `active`             | `enabled`                |                                                                                         |
