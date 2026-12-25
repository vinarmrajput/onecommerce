# OneCommerce

OneCommerce helps merchants review incoming orders and track inventory, customers, payments and expenses. The dashboard and message receiver are deployed separately. The dashboard can use signed anonymous browser sessions for basic testing, with optional Basic Auth as an extra access gate. The receiver validates signed webhook deliveries.

## Run locally

Use Node.js 24. The application and Node test suites use the standard library. From the repository root, run the following commands.

```sh
npm --prefix dashboard run build
npm --prefix dashboard test
npm --prefix receiver test
npm --prefix legacy/local test
npm --prefix dashboard run dev
```

Open http://127.0.0.1:3000 for the dashboard preview. It uses a test identity and local SQLite storage under `dashboard/data/local.sqlite`; the receiver uses `receiver/data/local.sqlite`. Both paths are ignored by Git and persist across local restarts. Keep these servers local. For the earlier standalone SQLite version, see [the local app instructions](legacy/local/README.md).

To exercise Instagram Unified Login locally, also run `npm --prefix receiver run dev`. Configure `dashboard/.env.local` and `receiver/.env.local` from their `.env.example` files, then expose the receiver on a public HTTPS URL and register `<public URL>/instagram/oauth/callback` in Meta. Local data remains until you delete the ignored SQLite files.

## Deploy on Render

The root `render.yaml` defines two Node web services: `onecommerce-dashboard` and `onecommerce-receiver`, plus a managed Render PostgreSQL database. The receiver remains public for Meta webhooks. Both services bind to Render's `PORT` on `0.0.0.0`, expose `/healthz`, and run PostgreSQL migrations during startup.

Create the two Render Web Services and a Render PostgreSQL database from this repository, or create a Render Blueprint and fill the prompted secret values. Use the same random 64-character hex value for dashboard `CALLBACK_KEY` and receiver `CONTROL_KEY`. After Render gives both services their URLs, set `RECEIVER_ORIGIN` to the receiver URL and set `DASHBOARD_ORIGIN` to the dashboard URL. Set `META_REDIRECT_URI` to the receiver URL plus `/instagram/oauth/callback`, then update Meta's OAuth redirect URI and Instagram webhook callback to the deployed receiver URL plus `/instagram/webhook`. The Meta app must subscribe to `messages`.

For a basic multi-browser test deployment, leave `DASHBOARD_AUTH_USER` and `DASHBOARD_AUTH_PASSWORD` unset and set a stable `DASHBOARD_SESSION_SECRET`. The dashboard then assigns each browser profile a signed `HttpOnly` cookie and uses it as the data owner. Clearing cookies or using another browser creates a new test owner; this is not real authentication.

Render PostgreSQL is now the production database. Local development and tests still use SQLite so they remain self-contained. The first Render database is configured as `0.5c-1g`; change that plan in `render.yaml` if the expected traffic or budget requires it. Existing local SQLite data is not copied automatically—export/import it before using the production dashboard if you need those records.

## Project layout

- [Dashboard](dashboard/README.md) contains the web interface, order extraction, channel integrations, worker, database migration, deployment bundle and tests. Edit `web/` and `worker/`, then rebuild `dist/`.
- [Receiver](receiver/) contains the standalone callback worker at `dist/server/index.js`, verification tests and migrations. Apply the migrations in filename order to a separate database. The worker reads `CONTROL_KEY` and `ENCRYPTION_KEY` from server secrets. The dashboard's `CALLBACK_KEY` must match the receiver's `CONTROL_KEY`. Instagram Unified Login additionally requires `META_APP_ID`, `META_APP_SECRET`, `META_UNIFIED_LOGIN_CONFIG_ID`, `META_REDIRECT_URI` and `DASHBOARD_ORIGIN`; see the dashboard guide.
- [Local app](legacy/local/) contains the original standalone application with stock, payments, reporting and backup tests.

Local tests use synthetic messages. Live WhatsApp and Instagram access requires merchant authorization and configuration with Meta. See the [pilot setup guide](dashboard/README.md) before enabling any imports.

## Additional checks

The standalone channel connector and its original webhook tests are in `legacy/connector/`. The `checks/` directory covers dashboard rendering, stock changes, message formats and delivery between the two workers using an in-memory receiver.

```sh
node --test checks/*.mjs legacy/connector/test-handler.mjs
node legacy/connector/connector.mjs --test
```

The optional local browser suite runs with `sh legacy/browser/run.sh` on Linux with Python Playwright, Chromium at `/usr/bin/chromium`, zip and unzip. It uses ports 3111 and 3115, packages the downloadable local app and checks backup restoration and persistence in temporary directories. Use `sh legacy/local/package.sh` to rebuild just the ZIP.

The hosted diagnostics in `tools/` contact the configured services. They require operator access. Feed secrets through secure standard input and keep them out of logs and shell history. The local checks above require no live credentials.

## Imported Sites snapshots

| Component | Sites version | Source commit |
| --- | ---: | --- |
| Merchant dashboard | 5 | `32c67d06fe1028772c54bd1fcf238afd7d5d1b56` |
| WhatsApp receiver and test callback | 2 | `dcc85129e88434727da049c651a7f825bd113945` |

## Recovery references

Use the Sites source repositories for the commits above. The SHA-256 checksums below identify the corresponding deployment archives, which contain the built workers and migrations.

- Dashboard project `appgprj_6b22d3418aa8819196e0b28c9dd694ba`
  - Archive `sha256:410191aef91fcf6c78cc260dd5d93aab235f4483190a0edb203d53088e52dbd3`
- Receiver project `appgprj_6b22dad1201481919b0da401fcfe3fcb`
  - Archive `sha256:502111ed22d6a94225e675cd27f4e4017165d76a652c585458a1974da8e978bc`

Keep app secrets, access tokens, customer messages and local databases outside version control.
