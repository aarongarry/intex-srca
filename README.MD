# Solomon Rise and Care Association

The SR&C site includes public program pages, an inquiry form, and a staff portal for managing relationships and users. Express serves the public pages with EJS. The staff portal uses plain JavaScript and the same Express server. Knex connects the app to PostgreSQL.

## Run locally

You’ll need Node.js 22 or newer with npm, PostgreSQL running locally, and either the `psql` command or pgAdmin. Run the commands below from the repository root.

### 1. Install the app

```sh
npm ci
```

### 2. Set up the database

If you already have the SR&C database, use its existing name and skip initialization. Some teammates use `src` locally. The example configuration uses `srca`.

For a **new local database**, use a local PostgreSQL role with permission to create and initialize it. Replace `postgres` below if your local role has a different name.

```sh
createdb -h localhost -U postgres srca
psql -h localhost -U postgres -d srca -v ON_ERROR_STOP=1 -f db/01_schema.sql
psql -h localhost -U postgres -d srca -v ON_ERROR_STOP=1 -f db/02_seed_sample.sql
psql -h localhost -U postgres -d srca -v ON_ERROR_STOP=1 -f db/03_field_app.sql
psql -h localhost -U postgres -d srca -v ON_ERROR_STOP=1 -f db/04_university_board.sql
```

In pgAdmin, create the database, open its Query Tool, then run `db/01_schema.sql` followed by `db/02_seed_sample.sql`, `db/03_field_app.sql`, and `db/04_university_board.sql`. The sample seed creates demo users and records. Use it only in a disposable local or isolated demo database. For schema details, see [Database setup](db/README.md).

### 3. Configure and start the app

```sh
cp -n .env.example .env
```

Open `.env` and set `DB_NAME` to the database you initialized, `DB_USER` to your PostgreSQL role, and `DB_PASSWORD` to that role’s password. Use an empty password only if your local PostgreSQL configuration permits it. Keep `.env` out of Git. The defaults for a standard local connection are `DB_HOST=localhost`, `DB_PORT=5432`, and `DB_SSL=false`.

```sh
npm start
```

| Page | Local address |
| --- | --- |
| Public site | [localhost:3000](http://localhost:3000/) |
| Contact form | [localhost:3000/contact](http://localhost:3000/contact) |
| Staff portal | [localhost:3000/admin/](http://localhost:3000/admin/) |
| Field app | [localhost:3000/field/](http://localhost:3000/field/) |

If you prefer to set the database name for a single run, use `DB_NAME=src npm start`.

## Verify the main workflows

Use a local database loaded with the sample seed. Demo staff emails and the shared demo password are listed in the [database guide](db/README.md).

### Public inquiry and CRM

1. Open **Contact** and submit an inquiry using a test address such as `local-test@example.org`. Check the consent box and look for the confirmation on the page.
2. Sign in to the staff portal as an admin and open **CRM → Website Inquiries**. Expand the new inquiry to read the message.
3. Change its follow-up status or assign an owner, add a staff note, then reopen it to confirm the changes persisted. Follow-up is shared by inquiries tied to the same CRM account.
4. Submit again with the same email in different capitalization. Both messages should appear, with one contact in **Contacts and Organizations**.

The inquiry form saves submissions to PostgreSQL. The separate email link opens the visitor’s mail app.

### Staff invitation

1. Sign in as an admin and select **Users & Roles → Invite User**.
2. Enter a test name and an unused `example.org` address, select **Viewer**, and create the setup link.
3. Open the copied link in a private browser window on the same machine. Set a password, then sign in with the test email and password.
4. Reopen the same setup link and verify it cannot activate the account again. Check that the account appears as **Active** in the original admin window.

Admins share setup links privately. Links expire after 24 hours. A link created using `localhost` opens on the machine that is running the app.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Public pages load but inquiries or sign-in fail | Check the Node terminal. Confirm PostgreSQL is running and that the app points to the initialized database. |
| `database "srca" does not exist` | Set `DB_NAME=src` if your database is named `src`, then restart Node. |
| PostgreSQL reports a missing table or view | Check the database name and whether `db/01_schema.sql` ran successfully. Apply the schema to a fresh database for a clean setup. |
| `EADDRINUSE` | Stop the old Node process with Ctrl+C or run `PORT=3001 npm start` and use that port in the browser. |
| Old buttons still appear after pulling | Restart the server from the checkout you updated, verify the port, then refresh the page. |

For deployment, provide the database connection settings as environment variables. Production mode requires a stable `SESSION_SECRET` and HTTPS for staff session cookies. See [the environment template](.env.example) for the variable names.
