## My system: KontrataLumina: Contract Expiry Tracker

**Developer:** Benedict Gamba (BSIT-3A)

### The problem in my own words
The municipality's procurement office handles contracts for internet, security guards and janitorial services, but the expiry dates are scattered across separate folders. Nobody sees a contract is about to end until the service is already interrupted. KontrataLumina puts every supplier, contract and renewal in one system and lists contracts expiring within 30 days first, so renewals can be done before a lapse.

### Roles
| Role | What they can do |
| --- | --- |
| Procurement officer | Log in; full create, read, update and delete on suppliers, contracts and renewals; see all contracts across all departments, with expiring ones listed first |
| Department head | Log in; view only the contracts of their own department and each contract's renewal history; cannot create, edit or delete anything |

### Resources (my database tables)
| Resource | Fields |
| --- | --- |
| users | id, name, email, password_hash, role (`procurement_officer` / `department_head`), department_id (null for officers) |
| departments | id, name |
| suppliers | id, name, service_type, contact_person, contact_number, email |
| contracts | id, supplier_id, department_id, title, start_date, end_date, amount, status |
| renewals | id, contract_id, renewed_on, previous_end_date, new_end_date, amount, remarks |

`contracts.supplier_id` and `contracts.department_id` are foreign keys, `renewals.contract_id` is a foreign key to `contracts`, and `users.department_id` is a foreign key to `departments`.

### Key feature
The contracts list is sorted in PHP so that contracts expiring within the next 30 days come first (with a computed `days_left`), and each contract shows its renewal history. This has to be done in PHP because the API decides which rows a user may see and in what order. If it were only in React, anyone could call the endpoint directly and skip the department filter or the role check.

### Rules (who can do what)
1. Every PHP endpoint checks the logged-in user's role on the server; React only hides buttons, it is never the protection.
2. Only the procurement officer can create, update or delete suppliers, contracts and renewals; any write attempt by a department head returns 403.
3. A department head's contract queries are always filtered by `department_id` from their session, never from a value sent by the browser.
4. A renewal's `new_end_date` must be later than the contract's current `end_date`; PHP rejects it otherwise and updates the contract's `end_date` when it is accepted.
5. A contract's `end_date` cannot be earlier than its `start_date`.
6. A supplier that still has contracts cannot be deleted.
7. Passwords are stored hashed (`password_hash`), and all SQL uses prepared statements with `?` placeholders.

---

## Backend (Activities #3 and #4)

| File | What it is |
| --- | --- |
| `database.sql` | Activity #3: tables, foreign keys, ENUMs and sample data (safe to import twice) |
| `api/_db.php`, `api/_auth.php`, `api/_rules.php` | Activity #4 helpers (start with `_`, blocked from direct access by `.htaccess`) |
| `api/auth.php` | Login (POST), who am I (GET), logout (DELETE) |
| `api/suppliers.php`, `api/contracts.php`, `api/renewals.php` | One file per resource, `switch` on GET / POST / PUT / DELETE |
| `api/departments.php` | Read-only list of departments |
| `api/health.php` | Checks that PHP can reach the database |
| `docs/API-TESTING.md` | Every endpoint, every rule, and the pass/fail request to try in Postman |
| `frontend/` | React (Vite) app: login, contracts (expiring first, search, filters, paging), suppliers, renewals |

### Run it on your laptop (XAMPP)
1. Start **Apache** and **MySQL** in XAMPP. Keep this folder inside `C:\xampp\htdocs\`.
2. In phpMyAdmin create your own database (example: `kontratalumina`) and **import `database.sql`**.
3. Copy `api/config.local.example.php` to `api/config.local.php` and put your database name in it (this file is git-ignored).
4. Open `http://localhost/<your-folder>/api/health.php` and check that it shows `"db": "ok"`.
5. To test the API by hand, follow `docs/API-TESTING.md` in Postman (use `http://localhost/<your-folder>/api` as the base URL and keep cookies on).
6. To run the website: `cd frontend`, `npm install`, `npm run dev`, then open the address Vite prints. Vite forwards `/api` to XAMPP, so the React code only uses relative paths.
7. Before a pull request: `npm run build` inside `frontend/` and commit `frontend/dist` (the server publishes the built app).

Contract dates in the sample data are relative to the day you import, so **import `database.sql` again on the day you test**.

### Demo logins (sample data only)
| Role | Email | Password |
| --- | --- | --- |
| Procurement officer | `officer@kontratalumina.test` | `officer@123` |
| Department head, Office of the Mayor | `head.mayor@kontratalumina.test` | `head@123` |
| Department head, General Services Office | `head.gso@kontratalumina.test` | `head@123` |
| Department head, Municipal Health Office | `head.mho@kontratalumina.test` | `head@123` |
| Department head, Public Safety Office | `head.pso@kontratalumina.test` | `head@123` |

### Extra checks the API makes (beyond the 7 rules)
- Missing or invalid fields return **422** with a `fields` object that says what is wrong.
- A terminated contract cannot be renewed (409).
- `previous_end_date` of a renewal is copied from the contract by the server; the client cannot send it.
- Only the **latest** renewal of a contract can be deleted or have its `new_end_date` changed (409 otherwise), so the renewal history always adds up.
- A department head asking for another department's contract gets **404**, so the API does not reveal that it exists.


---

## New frontend (KontrataLumina v2)

The original frontend has been replaced with a fresh dark-mode React/Vite interface. The backend API, database schema, and README-defined role rules are retained.

### Frontend features
- Galaxy-inspired dark interface using the supplied KontrataLumina logo and reference palette.
- Email/password login with demo-account shortcuts below the Sign In button.
- Procurement officer workspace with create, read, update, and delete screens for suppliers, contracts, and renewals.
- Department head workspace with read-only access to their own department's contracts and renewal history.
- Dashboard summary, supplier and department views, contract search, status indicators, and 30-day renewal priority.
- Logout in the top bar; left-side navigation; no public registration flow.

### Run the new frontend
From the `frontend/` directory:

```bash
npm install
npm run dev
```

The Vite development server proxies `/api/` requests to the PHP project folder in XAMPP. Keep the repository folder inside `htdocs`, and make sure Apache and MySQL are running.

Before deploying or pushing the staging build:

```bash
npm run build
```

Commit the generated `frontend/dist/` folder together with your source changes. The build output is generated locally and is not a substitute for running the build command after later source edits.

### Demo access shown on the login page
Use the sample accounts listed in the Demo logins section above. These are sample credentials only; do not use real passwords.
