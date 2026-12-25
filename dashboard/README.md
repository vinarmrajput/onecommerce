# OneCommerce · private pilot

The dashboard runs as a Sites Worker. Authentication comes from Sites. Each visitor sees only records under their stable authenticated user ID. Demo store 1 accepts sample scenarios only. New stores begin empty, use an opaque reference for routing, and require explicit import activation per channel. Existing device-only records can be exported from Settings. No automatic upload is performed.

## Run checks

Use Node 24. Run `node scripts/build.mjs` and `node --test test/*.mjs`. Local tests use in-memory SQLite and synthetic deliveries. The dev script supplies a test identity and persists its local preview data in the ignored `data/local.sqlite` file. It must never be deployed as a public server. Deployment output is dist/server/index.js, dist/.openai/hosting.json and dist/drizzle.

## Pilot operator

Only enable after obtaining merchant authorization. Keep the dashboard owner-private. The separate public receiver must authenticate signed events before relaying the raw body and selected headers to the corresponding private route. The private site needs a Sites service credential in the relay's secret store. Never put it in a URL, browser code or a customer message. Until a relay is available, outside providers cannot reach this private deployment.

Configure the following values in the hosted secret manager. No test values enable live intake.
- CHANNELS_JSON is an array of objects, each with store (opaque store reference shown under Channels), channel, account, secret, and optionally waba. Use strings. Set a unique channel and account pair. Do not reuse website signing secrets across tenants.
- WhatsApp uses the phone number ID as account, the WABA ID as waba and the app secret. Instagram uses the professional Instagram account ID and the app secret. Subscribe to messaging events with the merchant's authorization. Use /webhooks/meta and set META_VERIFY_TOKEN. Only incoming text and supported caption or reply text are imported. Do not configure the demo store.
- Shopify uses the exact myshopify.com domain in X-Shopify-Shop-Domain and the webhook signing secret. Subscribe to orders/create at /webhooks/shopify.
- WooCommerce uses the exact X-WC-Webhook-Source URL with trailing slash and a unique webhook secret. Subscribe to order.created at /webhooks/woo. A WooCommerce setup ping may require separate handling at the public receiver.
- OPENAI_API_KEY and optionally OPENAI_MODEL enable opt-in server extraction. The store owner must explicitly enable AI. The message text and catalog will be sent to OpenAI. Fallback is rules-based. Confirm processing permissions first.

After configuration, enable imports under Channels, send a controlled test message and check Inbox. Pause to stop imports. To disconnect remove subscriptions and revoke credentials with the provider. New events are reviewed before inventory is deducted. The dashboard does not send automated replies, financial updates, outgoing shipments or changes to provider data. Website orders are compared against INR totals and SKU mappings. Mismatches require manual review. This is a pilot with operator-assisted authorization. It does not implement production embedded signup, full order history, cross-channel identity reconciliation or external access grants.

## Scale limits

Each individual store is a revision-guarded snapshot (1.8 MB cap). Conflict responses require a retry. Use a durable queue and normalized event/order tables before large-volume onboarding. Track data retention obligations before storing personal information. No real customer messages are included in tests.

## Isolated test callback

Channels > Check connection is a separate test path. The dashboard uses its server-only CALLBACK_KEY to control the dedicated OneCommerce test receiver. Run connection check sends a signed synthetic event to that host, verifies the returned match, then ends the session. No Meta account is used. Test with Meta is for a dedicated development app and a test number or Instagram professional test account. It requires matching provider credentials and subscription to messages. A test accepts only the exact text shown and discards other messages. Do not attach this temporary callback to a production subscription. The real test needs a second authorized sender. Only the fixed test phrase is matched against the demo catalog. No business records are modified.

This temporary test service does not make the dashboard or its production webhook routes public. In active business stores, visible Overview, Inbox and Channels views now check revision numbers every three seconds when imports are enabled. This is polling, not push.

## Direct Cloud API connection

## Instagram OAuth connection

Channels > Connect Instagram sends the signed-in store owner through Meta Unified Login. The public receiver creates an opaque, single-use OAuth state (10-minute expiry), performs the code exchange server-side, and encrypts the returned grant. The private dashboard receives only profile-safe fields: account ID, display name, handle and profile picture URL. One authorization may return multiple professional Instagram accounts; each can be removed independently from the store without affecting the others.

Set these server-side values on the receiver: `META_APP_ID`, `META_APP_SECRET`, `META_UNIFIED_LOGIN_CONFIG_ID`, `META_REDIRECT_URI`, and `DASHBOARD_ORIGIN`. `META_REDIRECT_URI` must exactly match the public HTTPS callback registered in Meta and end in `/instagram/oauth/callback`. Set the dashboard `CALLBACK_KEY` to the same value as the receiver `CONTROL_KEY`, and set `RECEIVER_ORIGIN` on the dashboard when it differs from the standard receiver origin. Apply receiver migrations `0002_instagram_oauth.sql` and `0003_instagram_inbox.sql` before enabling the button.

The redirect must be public HTTPS, even when the dashboard is local. For local testing, tunnel the receiver (not the private dashboard), register that receiver callback in Meta, and set `DASHBOARD_ORIGIN=http://127.0.0.1:3000`. The OAuth configuration must include `instagram_manage_messages` as well as the basic Instagram permission needed to discover assigned accounts. Reauthorize the account after changing the configuration. For production customers outside the app roles, Meta may require Advanced Access and App Review.

A disconnect removes that account's encrypted connection record after its last linked account is removed. Existing inbox threads and saved name aliases remain as historical records, and reconnecting does not automatically import old Meta history. It does not revoke the organizer's Meta consent or affect another selected Instagram account or another channel.

## Instagram inbox sync

New text DMs are delivered to the public receiver at `/instagram/webhook`, encrypted while queued, and synced into the organizer's existing Inbox when the dashboard opens or refreshes. Configure the endpoint and the same `META_WEBHOOK_VERIFY_TOKEN` in Meta Webhooks, subscribe to the Instagram `messages` field, and keep `META_APP_SECRET` configured so signed deliveries are accepted. The receiver ignores echoes, deleted events, unsupported attachments, and unlinked accounts; it acknowledges a queued message only after the private store has committed it.

The Inbox uses the sender's Instagram username when Meta permits the message lookup; Meta does not provide a sender's real display name in a DM webhook. If lookup is unavailable, the UI labels the thread with a scoped Instagram sender ID rather than presenting an invented name.

An organizer can use **Set customer name** on an Instagram thread to save a human-readable name and optional handle against that stable scoped sender ID. This local mapping is reused for future messages from the same sender.

## Instagram manual replies

Live Instagram threads in Inbox include a reply box. The dashboard sends only the conversation ticket and text to the private Worker; the public receiver retrieves the encrypted Unified Login grant and calls Meta's `/{instagram-account-id}/messages` Send API on `graph.facebook.com`. The token never reaches browser code. Sent text is added to the local thread after Meta confirms a message ID.

Replies are manual only and must follow Meta's messaging window and policy rules. For ordinary user-initiated DMs, send while the standard 24-hour response window is open. The connected Instagram professional account must have messaging access enabled, the app must subscribe to the `messages` webhook, and the Unified Login configuration must grant `instagram_manage_messages`.

This is a real-time inbox, not a full historic DM importer. Meta conversation history has separate access requirements and only supports the 20 most recent messages per conversation. Add historic import only after validating the organizer account's token/permissions and linked-Page requirements.

A store owner with a dedicated WhatsApp Cloud API app can use Channels > Connect WhatsApp. The private server verifies the selected number against Meta with a one-use access token and an app secret proof. It never calls registration, migration or messaging APIs. The app secret is encrypted in the isolated receiver. Configure the unique returned URL and verification token on the dedicated app, subscribe to messages, and ensure that the app is subscribed to the correct WhatsApp account. Avoid replacing another provider's live subscription. This is an operator setup for a business-owned Cloud API app. Standard phone-app onboarding needs an eligible provider or Meta Coexistence setup.

The receiver authorizes only the paired business and phone ID and validates the raw event signature. It encrypts pending message text, provider IDs and display names. Opening Overview, Inbox or Channels transfers them into the private store in batches, acknowledging only committed messages. They remain queued until synced. Each batch processes up to 20 messages starting from the oldest pending record. The receiver does not import historical conversations. Disconnecting drops the route and encrypted signing key after draining the queue. Remove the webhook subscription separately in Meta. The private store retains synced records.
