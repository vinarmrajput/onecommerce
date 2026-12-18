# OneCommerce for a single business owner

OneCommerce tracks orders, stock, customers, payments, refunds, expenses and fulfilment. The app runs in a browser and saves to a SQLite database on the computer hosting the server. The download includes all the interface assets. It contains fictional demo data and no private store records.

## Run on your computer

1. Install Node.js 24 LTS from https://nodejs.org/ if needed. Unzip this folder to a private, writable location.
2. Open a terminal in the unzipped folder containing server.js and run `node server.js`. No npm packages or external services are required.
3. Visit http://127.0.0.1:3000 in a recent browser. Leave the terminal running while you use the app. To stop, press Ctrl+C in the terminal. Run the same command again to resume.

The default address is only for your own computer. Anyone who can reach the server has full access to every store. There are no individual logins or staff permissions. Keep the server private. Avoid shared computers, public hosting and publicly exposed ports. Protect the device and backups with encryption. Store only customer details you need and have permission to use. Do not enter card details or payment credentials.

## Start a shop

- Try Mira Studio with fictional data. To keep your own records separate, click the store name or the owner initials, then choose **Create store**.
- Add products under **Inventory**. Each size and colour combination needs its own SKU. For CSV imports, download the provided template. Include one row per variant and a positive price in rupees. Imports create new records and reject duplicate SKUs.
- For orders from chat, use **Smart capture** and paste one product per line, with a quantity and exact SKU when available. For example, try the following with the demo store.

```
Name: Asha
2 MS-101
1 Everyday tote Black
COD
```

Matching runs locally using text rules. It may miss items, especially with informal language, so compare every draft to the original. Entering an order reduces available stock immediately. For an incorrect order, cancel before shipping and create a corrected one. Cancelled stock is automatically released. Only restock inspected returns in sellable condition. Customer and product edits preserve historic order details.

## Daily routine

- Set the date range to **Today** for sales and cash flow. The app uses Indian rupees and India Standard Time. Refresh the browser when starting a new day or after changes in another tab.
- Open the bell for packing, shipping, payment, refund and stock alerts. Click any order to change its status, add a tracking reference or print a receipt.
- Record only payments and refunds already exchanged. Partial payments leave a balance. Customer balances and order totals update as you record transactions. Use Payments → Transactions for an exportable history.
- Record expenditure in Expenses. Sales include shipping less discounts and exclude returned and cancelled orders. Net cash flow is recorded receipts less refunds and expenses on the transaction dates. This is not an accrual profit calculation. Receipts are not GST tax invoices.
- Channel names are manual labels. The app does not read inboxes, book deliveries, move money or automatically sync external stock.

## Back up and restore

Choose **Settings → Back up all stores** frequently. This downloads a SQLite snapshot containing all customer and business records in this installation. Keep dated copies in a secure location. CSV and JSON exports are for reporting. Use the SQLite snapshot for a full restore.

To move from the cloud preview to your computer, download the local app and a separate backup while the preview is available. The two installations do not sync.

1. Unzip into a new folder. Leave the existing installation untouched.
2. Before launching the new copy, create a folder named `data` beside `server.js`. Place a copy of your trusted backup inside it and rename the file `stores.sqlite`.
3. Stop any old server using the same port. Start the new copy and select your store. Verify the latest orders, payments and available stock.

## Verification and credits

Run `node --test` to verify the business rules and the SQLite write and backup flow with temporary data. The server checks the store revision with each update so a stale tab cannot overwrite a more recent change. This version loads a full store into memory for a single owner. Larger deployments should add authentication, granular permissions, normalized records, pagination and managed backups.

Inter and Lucide licenses are included under public.
