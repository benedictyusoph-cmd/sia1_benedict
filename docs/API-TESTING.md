# KontrataLumina: API testing guide

Base URL (local): `http://localhost/<your-folder>/api`  ·  Staging: `https://<you>-dev.aws-deployhost.online/api`

Re-import `database.sql` on the day you test: contract dates in the sample data are relative to the import day.
In Postman, keep **cookies on**: logging in sets the `KONTRATALUMINA` session cookie that every later request uses.
Send `Content-Type: application/json` on POST and PUT.

## 0. Health

| Request | Expected |
| --- | --- |
| `GET /health.php` | 200, `"db": "ok"` |

## 1. Login and roles (Rules 1, 2, 3, 7)

| Request | Expected |
| --- | --- |
| `POST /auth.php` `{"email":"officer@kontratalumina.test","password":"officer@123"}` | 200, user with `role: procurement_officer` |
| `POST /auth.php` with a wrong password | 401 |
| `POST /auth.php` with an unknown email | 401 (same message as a wrong password) |
| `POST /auth.php` `{}` | 422, `fields` has `email` and `password` |
| `GET /auth.php` while logged out | 401 |
| `GET /contracts.php` while logged out | 401 |
| `GET /suppliers.php` while logged out | 401 |
| `DELETE /auth.php` | 200, then `GET /auth.php` is 401 |
| Log in as `head.pso@kontratalumina.test` / `head@123`, then `GET /suppliers.php` | 403 |
| As that head: `POST /contracts.php`, `PUT /contracts.php?id=2`, `DELETE /contracts.php?id=2` | 403 each |
| As that head: `POST /renewals.php`, `PUT`, `DELETE /renewals.php?id=3` | 403 each |
| As that head: `GET /contracts.php` | 200, only Public Safety Office contracts (ids 2, 6, 9) |
| As that head: `GET /contracts.php?department_id=1` | 200, still only Public Safety contracts (the filter is ignored for heads) |
| As that head: `GET /contracts.php?id=1` (a Mayor's contract) | 404 |
| As that head: `GET /renewals.php?contract_id=1` | 404 |
| As that head: `GET /departments.php` | 200, only their own department |

## 2. Key feature: expiring within 30 days first

Log in as the officer.

| Request | Expected |
| --- | --- |
| `GET /contracts.php` | First rows are ids 3, 1, 2, 9 (7, 12, 25, 30 days left, soonest first). Then active ones (11, 7, 4, 5, 10), then expired (6), then terminated (8) |
| Contract id 9 (exactly 30 days left) | `expiry_state: expiring_soon` |
| Contract id 11 (31 days left) | `expiry_state: active` (just outside the window) |
| `GET /contracts.php?expiring=1` | Only ids 3, 1, 2, 9 |
| `GET /contracts.php?id=1` | Contract with `renewals` (2 entries, newest first) |
| `GET /contracts.php?q=janitorial` | Only matching titles/suppliers/departments |
| `GET /contracts.php?status=bad` | 400 |
| `GET /contracts.php?per_page=5&page=2` | `meta.total_pages` is 3, 5 rows or fewer |

## 3. Suppliers CRUD (Rule 6)

| Request | Expected |
| --- | --- |
| `GET /suppliers.php?q=net&service_type=internet` | 200, filtered list with `meta` |
| `POST /suppliers.php` `{"name":"Test Co","service_type":"other"}` | 201 |
| `POST /suppliers.php` `{"name":"","service_type":"x"}` | 422 with `fields` |
| `POST /suppliers.php` with `"email":"nope"` | 422 (`email`) |
| `PUT /suppliers.php?id=7` `{"contact_person":"New Name"}` | 200 (partial update) |
| `PUT /suppliers.php?id=999` | 404 |
| `DELETE /suppliers.php?id=1` | 409 (still has contracts) |
| `DELETE /suppliers.php?id=7` | 200 (no contracts) |

## 4. Contracts CRUD (Rule 5)

| Request | Expected |
| --- | --- |
| `POST /contracts.php` `{"supplier_id":1,"department_id":1,"title":"T","start_date":"2026-01-01","end_date":"2026-12-31","amount":1000}` | 201 |
| Same body with `end_date` earlier than `start_date` | 422 (`end_date`) |
| Same body with `start_date":"2026-02-31"` | 422 (not a real date) |
| `POST` with a `supplier_id` that does not exist | 422 |
| `PUT /contracts.php?id=4` `{"title":"New title"}` | 200 |
| `PUT /contracts.php?id=4` `{"end_date":"1999-01-01"}` | 422 (before start_date) |
| `DELETE /contracts.php?id=<new id>` | 200 |
| `DELETE /contracts.php?id=2` | 200 and `deleted_renewals: 1` (its renewal history goes with it). Re-import `database.sql` before section 5 |

## 5. Renewals CRUD (Rule 4)

| Request | Expected |
| --- | --- |
| `POST /renewals.php` `{"contract_id":4,"new_end_date":"<a date after its end_date>","amount":100000}` | 201, contract's `end_date` moves to `new_end_date`, `previous_end_date` is the old end date |
| `POST /renewals.php` with `new_end_date` equal to or before the current end date | 422 (`new_end_date`) |
| `POST /renewals.php` `{"contract_id":8,...}` (terminated) | 409 |
| `POST /renewals.php` `{"contract_id":6,...}` with a later date (expired) | 201 and the contract becomes `active` again |
| `POST /renewals.php` with `"previous_end_date":"2000-01-01"` in the body | Ignored: the server copies it from the contract |
| `GET /renewals.php?contract_id=1` | 200, newest first |
| `PUT /renewals.php?id=2` `{"remarks":"fixed typo"}` | 200 (latest renewal of contract 1) |
| `PUT /renewals.php?id=1` `{"new_end_date":"<any other date>"}` | 409 (not the latest renewal) |
| `DELETE /renewals.php?id=1` | 409 (not the latest) |
| `DELETE /renewals.php?id=2` | 200, contract 1's `end_date` rolls back to renewal 2's `previous_end_date` |

## 6. Other checks

| Request | Expected |
| --- | --- |
| `GET /contracts.php?id=abc` | 400 |
| `PATCH /contracts.php` | 405 |
| Open `/api/_db.php`, `/api/_auth.php`, `/api/_rules.php` or `/api/config.local.php` in the browser | 403 (blocked by `.htaccess`) |
| Open `/api/notes.php` | 404 (the template example endpoint was removed) |
