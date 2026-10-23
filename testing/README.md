# Testing BPMS on your own computer

The backend is not online yet, so testing runs on your own computer, against a separate test database called `bpms_test`. The site on Vercel still shows sample data; don't use it for testing.

## What you need installed

- Git
- PHP 8.3 or newer, with Composer
- Node.js 20 or newer
- MySQL 8, running

If the project's portable tools are in the `.tools` folder, the scripts use them automatically.

## Set up (once)

1. Pull the latest `main`.
2. Double-click **`setup.bat`** in the `testing` folder.

It installs the packages, creates `bpms_test`, and loads the directory accounts and the test rules. Your own `bpms` database is not touched.

**Reset before each test round:** run `testing\setup.bat` again. It wipes `bpms_test` back to a clean start.

## Test

Follow the test cases in **`TESTING-MANUAL.md`** in this folder: steps per role and screen, the expected result, and where to record Pass or Fail with your name.


1. Double-click **`start.bat`** in the `testing` folder. Two windows open (backend and frontend), and the browser opens `http://127.0.0.1:3000` after about 20 seconds. The first page can take a minute to load.
2. Sign in with one of the accounts below. The password for every account is `password`.
3. To stop, close the two BPMS windows.

**Supplier codes:** emails are not sent locally. When a supplier registers or asks for a password reset, double-click **`show-codes.bat`** in the `testing` folder to see the latest codes.

## Accounts

| Role | Email | Name |
|---|---|---|
| HoPE (Medical Center Chief) | v.lim@bpms.local | Dr. Victoria Lim |
| End user, Pathology | a.villanueva@bpms.local | Dr. Andrea Villanueva |
| End user, Radiology | j.morales@bpms.local | Dr. Joel Morales |
| End user, Nursing | g.umali@bpms.local | Grace Umali |
| Division Head, Medical Service | r.castillo@bpms.local | Dr. Ramon Castillo |
| Division Head, Nursing | l.banez@bpms.local | Leonora Bañez |
| Planning Officer | l.mercado@bpms.local | Liza Mercado |
| Budget Officer | j.ramos@bpms.local | Joselito Ramos |
| BAC Secretariat | c.deguzman@bpms.local | Carmela De Guzman |
| BAC Chairperson | e.bautista@bpms.local | Dr. Eduardo Bautista |
| BAC Member (Vice-Chair) | p.navarro@bpms.local | Engr. Patricia Navarro |
| TWG Evaluator | m.reyes@bpms.local | Mark Anthony Reyes |
| Procurement Officer | r.salvador@bpms.local | Rhea Salvador |
| Legal Officer | b.cruz@bpms.local | Atty. Benjamin Cruz |
| Accountant | t.aquino@bpms.local | Teresita Aquino |
| Inspection Officer | r.mendoza@bpms.local | Rolando Mendoza |
| COA Auditor | g.tan@bpms.local | Gloria Tan |
| Observer | n.villareal@bpms.local | Nestor Villareal |
| System Administrator | k.dizon@bpms.local | Kevin Dizon |
| Super Administrator | c.solano@bpms.local | Ma. Cristina Solano |

**Suppliers** have no ready-made accounts. Register one in the supplier portal (`/portal/register`), verify the email with the code from `show-codes.bat`, then approve it as the BAC Secretariat.

## About the test rules

Some steps wait for rules only BRHMC can give (`docs/brhmc/QUESTIONS-TO-FINISH.md`). So that they can still be tested, the setup loads stand-ins, shown in the screens as "(test entry)":

- procurement modes;
- required supplier documents;
- the completeness, post-qualification and conflict-check lists;
- the bid-opening quorum;
- the signature order and the performance rating.

The HoPE can also override a blocked step with a reason.

These are **not BRHMC policy**. They load only into a local test database: the command refuses any other database. The sealed-bid key and the password re-check also run in local test mode.

## If something goes wrong

| Problem | What to do |
|---|---|
| "Missing: PHP …" (or Composer, Node.js) | Install it, close the window, and run the script again |
| "Could not create the database" | Start MySQL. If your MySQL root account has a password, run `set BPMS_MYSQL_ROOT_PASSWORD=yourpassword` in a Command Prompt, then run `testing\setup.bat` from that same window |
| A window says the port is in use | Another backend or frontend is already running. Close it, or restart the computer |
| The screens show sample data | You started the frontend another way. Close it and use `testing\start.bat` |
| A page stays blank on the first load | Wait a minute; the first load compiles the page |

## The shared testing page

The test cases are also a web page where testers mark Pass, Fail or Blocked, add remarks and log defects, and everyone sees the same results: **`/testing.html`** on the deployed frontend (for example `https://<your-vercel-app>/testing.html`). Locally it is `http://127.0.0.1:3000/testing.html`.

- Each tester chooses their name under **Tester** at the top once; the browser remembers it.
- Each test round (1, 2, 3) keeps its own results.
- Screenshots are not uploaded on the page: send them in the team chat with the defect number.

**One-time Vercel setup, so results are shared:**

1. In the Vercel project for the frontend, open **Storage → Create Database → Upstash for Redis** (the free plan is enough), and connect it to the project. Vercel adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` by itself.
2. In **Settings → Environment Variables**, add `TESTING_ACCESS_CODE` with a code you choose. Testers enter it once; without it nobody can save. Share it in the team message, not in the repo.
3. Redeploy.

Until the store is connected, the page still works but keeps results in each browser only, and says so at the top.

**Changing the test cases:** edit `testing/TESTING-MANUAL.md`, then run `node testing/page/build.js`. It rebuilds `frontend/public/testing.html` from the manual. Commit both files.
