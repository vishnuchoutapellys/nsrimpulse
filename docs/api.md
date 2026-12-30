# API contract

All endpoints use `/api/v1` and return `{ success, data, message }` on success or `{ success: false, error: { code, message, details } }` on failure, except the database backup endpoint, which returns a binary download on success. Request validation uses Zod; unexpected server errors are logged server-side and returned as a generic `INTERNAL_ERROR`.

The same CORS policy handles preflight and normal requests. It permits the configured `WEB_ORIGIN`, NSR production domains, and supported local development origins; other browser origins are rejected.

| Method | Path | Access |
| --- | --- | --- |
| GET | `/health` | Public |
| GET | `/api/v1/public/overview` | Public |
| POST | `/api/v1/students/validate` | Public validation only; does not persist |
| POST | `/api/v1/auth/login` | Public; returns a password-change token for temporary credentials or a 15-minute student JWT |
| GET | `/api/v1/auth/session` | Student JWT; verifies the student still exists, is not discontinued, and has an account without a pending temporary-password change |
| POST | `/api/v1/auth/change-temporary-password` | Public with a valid short-lived password-change token |
| POST | `/api/v1/auth/forgot-password` | Public; attempts email and mobile OTP delivery independently and returns a challenge when either channel succeeds |
| POST | `/api/v1/auth/forgot-password/verify` | Public; verifies at least one successfully delivered OTP and returns a one-time reset token |
| POST | `/api/v1/auth/forgot-password/reset` | Public with a valid one-time reset token |
| GET | `/api/v1/students/:studentUid/portal` | Student JWT for the same `studentUid` |
| GET | `/api/v1/students/:studentUid/pocket-money` | Student JWT for the same `studentUid`; includes available balance and request receipts |
| POST | `/api/v1/students/:studentUid/pocket-money/withdrawals` | Student JWT for the same `studentUid`; reserves available funds for College Admin review |
| GET | `/api/v1/students/:studentUid/payments` | Student JWT for the same `studentUid` |
| POST | `/api/v1/payments/student` | Student JWT; submitted `studentUid` must match token |
| POST | `/api/v1/admin/auth/login` | Public College Admin login |
| POST | `/api/v1/{admin\|super-admin}/auth/forgot-password` | Public; accepts `{ identifier }`, responds generically with an opaque `challengeId` |
| POST | `/api/v1/{admin\|super-admin}/auth/forgot-password/verify` | Public; accepts `{ challengeId, otp }` and returns a one-time `resetToken` after successful verification |
| POST | `/api/v1/{admin\|super-admin}/auth/forgot-password/reset` | Public; accepts `{ resetToken, newPassword }`, resets the password and revokes existing admin sessions |
| GET | `/api/v1/admin/context` | College Admin JWT |
| GET | `/api/v1/admin/session` | College Admin JWT; validates the current account and college assignment |
| GET | `/api/v1/admin/students/search` | College Admin JWT; searches students in the admin's college across all courses and branches |
| GET | `/api/v1/admin/students/:studentUid` | College Admin JWT; student must belong to the admin's college |
| POST | `/api/v1/admin/students` | College Admin JWT; requires course fee and accepts book, dhobi, pocket-money, and fixed-deposit amounts; student is created in the admin's assigned college and credentials are generated/emailed |
| GET | `/api/v1/admin/pocket-money/withdrawals` | College Admin JWT; lists withdrawal requests in the admin's college |
| POST | `/api/v1/admin/pocket-money/withdrawals/:id/approve` | College Admin JWT; approves up to the requested amount, debits the wallet, and generates a receipt |
| POST | `/api/v1/admin/pocket-money/withdrawals/:id/reject` | College Admin JWT; rejects a pending request and releases its reserved balance |
| GET | `/api/v1/admin/reports/fee-collections` | College Admin JWT; fee allocations limited to the admin's college |
| POST | `/api/v1/admin/notifications/send-due-reminders` | College Admin JWT; counts upcoming dues only for the admin's college |
| POST | `/api/v1/admin/students/:studentUid/offline-payments` | College Admin JWT; student must belong to the admin's college |
| POST | `/api/v1/admin/students/:studentUid/certificates/issue` | College Admin JWT; student must belong to the admin's college; audits TC or Bonafide/Conduct generation and returns current outstanding fees |
| GET | `/api/v1/super-admin/context` | Super Admin JWT; includes colleges, locations, and College Admin account statuses |
| GET | `/api/v1/super-admin/session` | Super Admin JWT; validates the current account and role |
| POST | `/api/v1/super-admin/database-backup` | Super Admin JWT; configured local backend only, returns a PostgreSQL custom-format backup up to 3 MiB |
| GET | `/api/v1/super-admin/audit-logs` | Super Admin JWT; paginated recorded audit events with optional studentUid, adminId, collegeId, branchId, from, to and action filters |
| GET | `/api/v1/super-admin/students/search` | Super Admin JWT; cross-college student directory with optional college/branch filters |
| PUT | `/api/v1/super-admin/students/:id` | Super Admin JWT; updates student record and may correct the assigned course fee |
| GET | `/api/v1/super-admin/reports/fees` | Super Admin JWT; cross-college fee report with optional college/branch/year filters |
| POST | `/api/v1/super-admin/student-discounts` | Super Admin JWT; assigns a discount to a current student fee assignment |
| POST | `/api/v1/super-admin/colleges` | Super Admin JWT; creates a college and saves a manually entered location |
| DELETE | `/api/v1/super-admin/colleges/:id` | Super Admin JWT; refuses colleges with students or assigned College Admins |
| POST | `/api/v1/super-admin/admins` | Super Admin JWT; creates a College Admin with access to the selected college |
| PUT | `/api/v1/super-admin/admins/:id` | Super Admin JWT; updates College Admin ID, email, and account status |

Student and College Admin credentials use `Authorization: Bearer <accessToken>`. Student IDs are authorization-bound on every student data/payment route; changing the URL or request body to another ID is denied. The student payment endpoint is a development simulation, not a provider-verified payment flow. Refresh-token rotation and payment provider order/verification/webhook routes are not implemented yet.

For student session restoration, `/api/v1/auth/session` returns `data.studentUid` after validating the signed token and current account. Invalid or expired tokens return 401; unavailable student accounts return 403. College Admin and Super Admin restoration uses their respective `/session` endpoints, which return `data.adminId` after authorization. Restoration does not renew tokens.

Audit dates are inclusive UTC calendar dates (`YYYY-MM-DD`). `action` matches an exact event name (case-insensitive); `page` starts at 1 and `pageSize` defaults to 25 with a maximum of 100. Only stored audit events are included: older events without recorded actor information are shown as unknown. Student, college, branch, and administrator names or identifiers are resolved from current records when available and do not necessarily represent their historic values. A limited allowlist of financial details is returned; raw audit JSON and credentials are not exposed.

Admin student creation requires a valid email and mobile number but does not accept a Student ID or password; the seven-digit Scholar Number and temporary password are generated by the backend. The legacy registration endpoint also uses the same backend allocator. Notification provider settings are documented in [authentication.md](authentication.md).

Super Admin college creation accepts `{ "name": "College Name", "location": "City or area" }`. A manually entered location does not require an existing State record.

The College Admin submits fee components when creating an admission. These values are persisted to the student's fee assignment; later course-fee corrections are restricted to the Super Admin student-edit endpoint. Pocket-money requests are reserved against available funds while pending and only debit the stored balance after College Admin approval; approval records the request/approval timestamps, requested and approved amounts, transaction ID, and receipt number.

College Admin account status is `ACTIVE`, `HOLD`, or `BLOCKED`. Only active accounts can log in or continue using an existing session; hold and blocked accounts receive a status-specific message and must contact the Super Admin. Super Admin provisioning assigns the College Admin to one college; the admin can create, search, view, and report on students across that college. All courses remain available for selection. The backend assigns a `Main Campus` record for student storage when needed; admins do not manually configure branches. College Admins cannot access another college's data; only the Super Admin API can access cross-college student data. Legacy unauthenticated `/api/v1/college-admin/*` endpoints are disabled.

Certificate issuance accepts `{ "certificateType": "TRANSFER" | "BONAFIDE_CONDUCT", "fields": { ... } }`. The admin UI loads a scoped student record first, pre-fills available profile fields, and warns about unpaid fees. Outstanding fees do not block certificate generation; the issue endpoint recalculates the balance and writes the document fields and current due amount to the audit log.
