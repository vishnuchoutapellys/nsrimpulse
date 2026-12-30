# Database

The Prisma schema in `apps/backend/prisma/schema.prisma` models organization hierarchy, students, fee obligations, discounts, payment allocation, receipts, status history, and audit logs. Financial rows use restrictive deletes; historical student rows are retained and status-driven. Student profiles include optional mother name, date of birth, nationality, religion, caste/community, medium of instruction, and language fields used to prefill transfer and conduct certificates.

The `20261010120000_student_certificate_profile` migration adds these nullable profile columns, preserving existing student records.

The `20261112120000_admin_account_status` migration adds persisted `ACTIVE`, `HOLD`, and `BLOCKED` states for admin accounts. Existing inactive accounts are migrated to `BLOCKED`; College Admin access is denied unless the status is `ACTIVE`.

The `20261113130000_pocket_money_withdrawals_and_fee_breakdown` migration adds the student pocket-money balance, fee components on each fee assignment, and the audited withdrawal request/receipt records. Apply it with `npm run db:deploy` before using the updated portals. New admissions store the course fee and fee components as a fixed student assignment; only Super Admin can correct the course fee. Pocket-money requests reserve the requested amount while pending and debit the wallet balance when approved.

The `20261113180000_custom_college_location` migration allows Super Admin to enter a college location directly without requiring a preconfigured State/Location dropdown. Existing state-linked locations are unchanged; newly entered locations may have no state assigned.

The `20261215150000_scholar_number_allocation` migration adds a persistent Scholar Number sequence and allocation ledger. Student IDs remain in `Student.studentUid` for API compatibility, but new values are seven-digit numeric Scholar Numbers starting at `5540463`; allocation rows are retained when students are deleted so numbers cannot be reused. Apply the schema migration first, run `npm --workspace apps/backend run scholar-numbers:dry-run`, review its summary, and only then run `npm --workspace apps/backend run scholar-numbers:apply` to migrate existing records.

## Backups

The Super Admin Database Backup page can create a manual PostgreSQL custom-format download in a configured local backend. It is disabled by default and deliberately unavailable on Vercel and when `NODE_ENV=production`; it does not create scheduled backups or verify provider backups. The compressed download is limited to 3 MiB and 120 seconds. It contains sensitive account, student and financial data: keep it encrypted, access-restricted, and off shared devices. It excludes external files, provider configuration, and cluster-wide roles and tablespaces.

For local use, install a `pg_dump` version at least as new as the PostgreSQL server, set `DATABASE_BACKUP_ENABLED=true` and `DATABASE_BACKUP_PG_DUMP` to the executable's absolute path in the backend's private environment, then restart the backend. The download uses the backend's `DATABASE_URL`; confirm the target database before use. `pg_dump` needs a direct connection and permission to read all included data. Only an authenticated Super Admin can request a backup, and each attempt is audited. Never put connection strings or passwords in command arguments or logs.

For production, confirm the PostgreSQL provider, backup destination, retention, access controls, and budget before enabling provider-managed backups or point-in-time recovery. Do not rely on the local-only download as a production backup solution.

After provider setup, document and regularly test recovery into a separate isolated database; verify the restored schema and representative records without exposing personal data. Keep any independent backups encrypted and access-restricted. Do not restore over production without explicit authorization and a documented recovery plan.

## Local PostgreSQL connection errors

The local API reads `DATABASE_URL` from the repository-root `.env`. If login reports that the PostgreSQL credentials are invalid, update the URL with the actual password configured for the local `postgres` role; the application cannot reset or infer that password. URL-encode special characters in the password, then restart the backend. Confirm PostgreSQL is running and that the URL points to the intended host, port, and database before retrying admin login.

The API defaults to one Prisma database connection per application instance when `DATABASE_URL` has no `connection_limit` parameter. An explicitly configured `connection_limit` is preserved. This conservative limit reduces connection pressure but can queue concurrent requests; size it and `pool_timeout` for the provider's capacity, transaction duration, expected load and number of instances. In serverless deployments, use the provider's supported pooled connection URL when available: the per-instance limit does not cap total connections across instances.

If the backend logs Prisma `P2037`, `P2024`, or a PostgreSQL "too many connections" initialization error, check the provider's active connection limits and pooler configuration. Changing the application alone cannot release connections held by other services or increase the provider's quota. Avoid exposing connection strings in logs; do not terminate database sessions or change provider settings without authorization.

## Vercel Postgres

1. Create a repository-root `.env` file if one does not exist.
2. Set `DATABASE_URL` in `.env` to the Vercel Postgres connection string and configure the required backend environment variables described in [deployment.md](deployment.md) and [authentication.md](authentication.md). Keep `.env` private; it is ignored by Git.
3. Run `npm run db:generate`.
4. Run `npm run db:deploy` to apply the committed migrations to the hosted database.
5. Optionally run `npm run db:seed` only when demo data is wanted in that database.

Use `npm run db:migrate -- --name <migration-name>` only while developing a new schema migration. Use `npm run db:deploy` for hosted and production databases.
