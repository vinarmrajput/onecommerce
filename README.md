# OneCommerce

OneCommerce helps merchants review incoming orders and track inventory, customers, payments and expenses. The dashboard and message receiver are deployed separately. The dashboard is private. The receiver validates signed webhook deliveries.

## Run locally

Use Node.js 24. The application and Node test suites use the standard library. From the repository root, run the following commands.

```sh
npm --prefix dashboard run build
npm --prefix dashboard test
npm --prefix receiver test
npm --prefix legacy/local test
npm --prefix dashboard run dev
```

Open http://127.0.0.1:3000 for the dashboard preview. It uses a test identity and temporary in-memory storage. Keep this server local. For the earlier standalone SQLite version, see [the local app instructions](legacy/local/README.md).

## Project layout

- [Dashboard](dashboard/README.md) contains the web interface, order extraction, channel integrations, worker, database migration, deployment bundle and tests. Edit `web/` and `worker/`, then rebuild `dist/`.
- [Receiver](receiver/) contains the standalone callback worker at `dist/server/index.js`, the original verification tests and two migrations. Apply the migrations in filename order to a separate database. The worker reads `CONTROL_KEY` and `ENCRYPTION_KEY` from server secrets. The dashboard's `CALLBACK_KEY` must match the receiver's `CONTROL_KEY`.
- [Local app](legacy/local/) contains the original standalone application with stock, payments, reporting and backup tests.

Local tests use synthetic messages. Live WhatsApp and Instagram access requires merchant authorization and configuration with Meta. See the [pilot setup guide](dashboard/README.md) before enabling any imports.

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
