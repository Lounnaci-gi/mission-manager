<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/7420e9e1-8e8e-4e02-986f-12378a5d76f2

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

On Windows, double-click `start.bat` to build the production app, start it on this computer only, and automatically open http://localhost:3001 in your default browser. If an unrecognized server is already using port 3001, close it before starting the app.

For development, run `npm run dev`; the server also binds to the local computer by default.

## Cloudflare D1

The server can use the Cloudflare D1 database `missionpro` through the D1 REST API. Add these values to the ignored `.env.local` file to enable it:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN` with D1 read/write permissions

The server looks up `missionpro` by name by default. Set `D1_DATABASE_NAME` to use another database name, or optionally set `D1_DATABASE_ID` to bypass the lookup. Once those credentials are configured, all application API reads and writes go to D1. Without them, the server continues to use local `data.db`.

To move the current local application data to an empty D1 database, run `npm run migrate:cloudflare` for a read-only preview, then `npm run migrate:cloudflare -- --apply` to import it. The import includes users, sectors, employees, missions, and notifications; it does not modify `data.db`. A populated D1 database is not overwritten. If an import is interrupted, rerun with `--apply --resume` to insert any remaining rows without replacing existing IDs. `bdd.csv` is not read at runtime; it can remain as an archival source file.

If `missionpro` already has an incompatible `employees` schema, run `npm run schema:missionpro` to preview a safe promotion from the `mm_*` tables. Add `-- --apply` only after reviewing the preview. The migration archives the empty legacy employee and mission tables, promotes the application schema to the standard table names, and keeps the `mm_*` tables as rollback copies.
