# Activity #2: Your First Push to dev

**Deadline:** Wednesday, November 11, 11:59 PM · **Individual** · **20 points**

## Why GitHub

You already know why I asked for your GitHub username: so we can work together like a real software team.
From now on, you push all your work and progress to this **private repository**. I'm the **Project Manager**,
you're the **Developer**. I created the repo; you work in it.

Each of you has your **own assigned system**, explained in **PROJECT.md**. Everyone builds with the same tools:

- **React (Vite)** for the frontend: the pages people see and click
- **PHP API** for the backend: the logic and the rules
- **MySQL through XAMPP** for the database: where your data is saved

Same tools, different system for each of you.

## What you'll do

Copy this repository to your laptop, create **README.md** with your system's requirements, and send it back to
GitHub on the `dev` branch. This is the loop you'll repeat until your system is done:
**clone once, then edit → commit → push to `dev`**.

You need **Git**, **VS Code** and **XAMPP** on your laptop, and my invitation to this repo **accepted**.

## Steps

### 1. Tell Git who you are (first time only)

In VS Code: **Terminal → New Terminal**, then run with your own details:

```
git config --global user.name "Juan Dela Cruz"
git config --global user.email "the-email-of-your-github-account@example.com"
```

Use the **same email as your GitHub account**, so your commits show under your username.

### 2. Clone this repository and switch to dev

Clone it into XAMPP's **htdocs** folder, so you can keep working on it there for your project.
Go to htdocs first, then run (use your own repository name, shown at the top of this page):

```
cd C:\xampp\htdocs
git clone https://github.com/mit-adrian/it304-3a-delacruz-juan.git
cd it304-3a-delacruz-juan
git checkout dev
git pull
```

On a Mac, the first line is `cd /Applications/XAMPP/xamppfiles/htdocs` instead.
When Git asks you to sign in, use **your** GitHub account, the one I invited.

### 3. Open it and read PROJECT.md

```
code .
```

Read **PROJECT.md** fully: the problem, the modules, the rules and how you'll be graded.

### 4. Create README.md

In VS Code, create a new file named exactly **README.md** in the top folder of the repository, next to PROJECT.md
(not inside `api` or `frontend`). On `dev` there is no README.md yet: you're making it.
If you already see a README.md, you're still on the `main` branch: run `git checkout dev` first.
Paste this and fill in every part **in your own words**:

```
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
- Every PHP endpoint checks the logged-in user's role on the server; React only hides buttons, it is never the protection.
- Only the procurement officer can create, update or delete suppliers, contracts and renewals; any write attempt by a department head returns 403.
- A department head's contract queries are always filtered by `department_id` from their session, never from a value sent by the browser.
- A renewal's `new_end_date` must be later than the contract's current `end_date`; PHP rejects it otherwise and updates the contract's `end_date` when it is accepted.
- A contract's `end_date` cannot be earlier than its `start_date`.
- A supplier that still has contracts cannot be deleted.
- Passwords are stored hashed (`password_hash`), and all SQL uses prepared statements with `?` placeholders.

Save it (**Ctrl+S**, or **Cmd+S** on a Mac).

### 5. Commit and push to dev

```
git add README.md
git commit -m "Activity 2: system requirements"
git push
```

The last line should end with `dev -> dev`.

### 6. Check it on GitHub

Open this repository on github.com, click the branch menu (it says **main**) and choose **dev**.
You should see your README, and your commit with **your** username. If it's on `dev`, you're done.

## Rules

- **Clone it.** Editing on the GitHub website doesn't count.
- **Push to `dev` only.** `main` is protected; GitHub will refuse it.
- **Use your own GitHub account.** I check whose username is on the commit.
- **Don't delete or rename** PROJECT.md or this file.
- **Your own words.** Copying PROJECT.md word for word, or a classmate's README, gets no credit for that part.

## How it's graded (20 points)

| Criterion | Points |
| --- | --- |
| README.md committed on `dev`, from your own account, by Nov 11, 11:59 PM | 6 |
| Problem in your own words | 3 |
| Roles: at least 2, each with what they can do | 3 |
| Resources: at least 3, each with its fields | 4 |
| Key feature, and why it's checked in PHP | 2 |
| Rules: at least 3 "who can do what" | 2 |

## If something goes wrong

| You see | Do this |
| --- | --- |
| `Repository not found` or `403` when cloning | Accept the invitation first. If you did, Git is signed in to another GitHub account: sign out (Windows: Credential Manager → remove github.com) and clone again. |
| `Cannot find path 'C:\xampp\htdocs'` | XAMPP isn't installed, or it's in another folder. Install XAMPP, or `cd` to the htdocs folder where your XAMPP is. |
| `error: pathspec 'dev' did not match` | Run `git fetch`, then `git checkout dev` again. |
| `Author identity unknown` | Do step 1, then commit again. |
| `nothing to commit` | README.md isn't saved, or it's in the wrong folder. Save it next to PROJECT.md, then `git add` and commit again. |
| A README.md is already there before you create one | You're on `main`. Run `git checkout dev`; it disappears, then create yours. |
| `rejected ... main` or `protected branch` | You're on `main`. Run `git checkout dev`, then push. |
| `rejected ... fetch first` | Run `git pull`, then `git push` again. |
| Your commit shows a name with no profile picture | Your Git email isn't your GitHub email. Fix step 1; your next commit will show correctly. |

Still stuck? Send me a screenshot of the full terminal message, not just the last line.
