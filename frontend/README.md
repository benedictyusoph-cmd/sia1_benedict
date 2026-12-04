# KontrataLumina Frontend v2

This is a completely new React + Vite frontend. It uses the existing PHP API with relative `/api/` requests.

## Run locally
1. Put the full project folder in XAMPP `htdocs`.
2. Start Apache and MySQL and import the project's `database.sql`.
3. Configure `api/config.local.php` as described in the root README.
4. In this folder run `npm install` then `npm run dev`.

## Build for staging
Run `npm run build` in this folder, then commit `dist/` with the source changes.

The login page has Demo Access shortcuts for the sample accounts in the root README. Procurement officers can manage suppliers, contracts, and renewals. Department heads can only view their own department's contracts and renewal history; these permissions are enforced by the PHP API.
