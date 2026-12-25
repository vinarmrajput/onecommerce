# Meta review risk and unrelated exposed content

Audit date: 2026-12-18. Scope: current `/Users/mandeep/src/onecommerce` worktree, including uncommitted changes. No application code was edited. Current worktree changes are `dashboard/dist/server/index.js`, `dashboard/worker/index.js`, `receiver/dist/server/index.js`, plus untracked `dashboard/web/privacy-policy.html` and `dashboard/web/data-deletion.html`; the Render build regenerates dashboard `dist` from source, so these changes are not deployed merely because they exist locally.

## Exposed routes, pages, and reviewer-visible content

### Takeaway

The deployed blueprint has two web services. The dashboard root is a commerce workspace, not an Instagram-only review surface; the receiver is the public Meta callback service. A reviewer who opens the dashboard can see the demo store and many unrelated functions before reaching Instagram.

### Cited Findings

- Render defines public `onecommerce-dashboard` and `onecommerce-receiver` services, with `/healthz` on both. Dashboard Basic Auth variables are optional; without them, the dashboard creates signed anonymous browser sessions. — [render.yaml:1-29](/Users/mandeep/src/onecommerce/render.yaml:1), [dashboard/scripts/render.mjs:9-56](/Users/mandeep/src/onecommerce/dashboard/scripts/render.mjs:9)
- Dashboard request routing exposes `GET /privacy-policy`, `GET /data-deletion`, `POST /api/data-deletion`, authenticated `/api/*` store/channel/test routes, `/webhooks/meta`, `/webhooks/shopify`, and `/webhooks/woo`; all remaining names are static assets or 404. — [dashboard/worker/index.js:134-163](/Users/mandeep/src/onecommerce/dashboard/worker/index.js:134)
- The receiver wrapper exposes public `GET /healthz`; the gateway handles `/instagram/oauth/callback`, `/instagram/webhook`, `/whatsapp/:id`, temporary `/meta/:id`, and Bearer-protected `/instagram-control`, `/live-control`, and `/control`. — [receiver/scripts/render.mjs:26-35](/Users/mandeep/src/onecommerce/receiver/scripts/render.mjs:26), [receiver/dist/server/index.js:230-269](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:230), [receiver/dist/server/index.js:271-360](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:271)
- The dashboard’s hash pages are `Overview`, `Orders`, `Inventory`, `Customers`, `Payments`, `Expenses`, `Reports`, `Channels`, `Inbox`, and `Settings`. These are client-side pages under the same `/` URL, not separate public routes. — [dashboard/web/app.js:9-11](/Users/mandeep/src/onecommerce/dashboard/web/app.js:9), [dashboard/web/app.js:94-100](/Users/mandeep/src/onecommerce/dashboard/web/app.js:94), [dashboard/web/app.js:446-452](/Users/mandeep/src/onecommerce/dashboard/web/app.js:446)
- On the first store request, store 1 is created from the demo seed. The demo is named `Mira Studio`, owned by `Ananya Rao`, and contains synthetic products, 190 customers, 60 days of orders, expenses, and sample inbox records. — [dashboard/worker/index.js:45-59](/Users/mandeep/src/onecommerce/dashboard/worker/index.js:45), [dashboard/web/seed.js:3-49](/Users/mandeep/src/onecommerce/dashboard/web/seed.js:3)
- The demo inbox visibly contains synthetic Instagram and WhatsApp conversations such as `Tara Verma`, `Aarav Sen`, `Sonia Kapoor`, and WhatsApp sample conversations. — [dashboard/web/inbox.js:4-18](/Users/mandeep/src/onecommerce/dashboard/web/inbox.js:4)
- Channels renders WhatsApp, Instagram, Shopify, and WooCommerce cards. It also exposes synthetic scenario tests, a Meta test path, optional AI message analysis, and generic commerce setup controls. — [dashboard/web/app.js:474-511](/Users/mandeep/src/onecommerce/dashboard/web/app.js:474), [dashboard/web/app.js:520-527](/Users/mandeep/src/onecommerce/dashboard/web/app.js:520), [dashboard/web/app.js:566-582](/Users/mandeep/src/onecommerce/dashboard/web/app.js:566)
- Instagram connection is only a real OAuth action for a non-demo store. On the demo store, the reviewer must create or select a private store first; the modal explicitly says demo orders and products stay separate. — [dashboard/web/app.js:691-695](/Users/mandeep/src/onecommerce/dashboard/web/app.js:691)
- The app includes ordinary order, inventory, customer, payment, expense, reporting, export/backup, smart-capture, and optional OpenAI analysis workflows. These are unrelated to an Instagram messaging permission review. — [dashboard/web/app.js:107-168](/Users/mandeep/src/onecommerce/dashboard/web/app.js:107), [dashboard/web/app.js:247-249](/Users/mandeep/src/onecommerce/dashboard/web/app.js:247), [dashboard/web/app.js:327-332](/Users/mandeep/src/onecommerce/dashboard/web/app.js:327)
- The legacy standalone app and legacy connector are not referenced by `render.yaml`; they are not part of the two current Render services. They contain a separate local commerce UI and older Instagram/WhatsApp flows, so they should be excluded from Meta screenshots, reviewer instructions, and any submitted deployment artifact. — [render.yaml:1-66](/Users/mandeep/src/onecommerce/render.yaml:1), [legacy/local/README.md:1-18](/Users/mandeep/src/onecommerce/legacy/local/README.md:1), [legacy/connector/connector.mjs:200-225](/Users/mandeep/src/onecommerce/legacy/connector/connector.mjs:200)

### Inferences

- Must fix: provide the reviewer a direct, stable path to a non-demo store, then `Channels → Connect Instagram → Meta authorization → Inbox`. If the reviewer follows the default demo path, they will see synthetic data and no live Instagram connect control.
- Should clean: hide or omit WhatsApp, Shopify, WooCommerce, AI, scenario tests, reports, payments, inventory, and unrelated commerce pages from the review tenant or review instructions. They are legitimate product features, but they dilute the requested Instagram use case.
- Can leave in the repository: `legacy/` and test fixtures are not exposed by the current Render blueprint. They should still be excluded from the review build and screenshots.

### Gaps

- The repository cannot prove which dashboard URL, Basic Auth values, Meta test account, or production store state a remote reviewer will receive. Those are deployment and App Dashboard configuration inputs, not local source facts.

## Instagram behavior, permissions, OAuth, and deletion compliance

### Takeaway

The code implements a narrow Instagram messaging workflow—connect professional accounts, receive signed text DMs, display them in Inbox, look up a sender username when possible, and send manual text replies. It does not request scopes in source; the Meta Login configuration identified by `META_UNIFIED_LOGIN_CONFIG_ID` controls the actual permissions. The current deletion pages are useful user instructions, but the repository does not show a Meta signed-request data-deletion callback or deauthorization callback.

### Cited Findings

- OAuth uses `https://www.facebook.com/dialog/oauth` with `client_id`, `config_id`, `redirect_uri`, `response_type=code`, and a single-use state; no `scope` parameter appears in the repository. — [receiver/dist/server/index.js:22-45](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:22)
- The callback exchanges the code server-side, calls `GET /v27.0/me/assigned_instagram_accounts?fields=id,name,username,profile_picture_url`, stores the grant encrypted, and returns only account/profile-safe fields to the dashboard. — [receiver/dist/server/index.js:47-63](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:47), [receiver/dist/server/index.js:171-195](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:171)
- Manual replies call `POST https://graph.facebook.com/v27.0/{instagram-account-id}/messages` with a recipient ID and text. Sender-name enrichment calls `{message-id}?fields=from`. — [receiver/dist/server/index.js:65-85](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:65), [receiver/dist/server/index.js:126-134](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:126)
- Production inbound Instagram traffic uses `GET /instagram/webhook` for verification and signed `POST /instagram/webhook` deliveries. The receiver accepts text messages, rejects echoes/deleted/unsupported/unlinked events, encrypts queued records, and the dashboard acknowledges them only after committing them to the private store. — [receiver/dist/server/index.js:136-169](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:136), [dashboard/worker/instagram.js:53-65](/Users/mandeep/src/onecommerce/dashboard/worker/instagram.js:53)
- No source code calls Facebook Page, Page conversations, comments, publishing, ads, Instagram content, or historical conversation APIs. The code also contains no literal `instagram_basic`, `instagram_manage_messages`, or `instagram_business_manage_messages` scope request. — [receiver/dist/server/index.js:47-85](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:47), [receiver/dist/server/index.js:136-169](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:136)
- The local setup guide says the Unified Login configuration must include `instagram_manage_messages` and a basic Instagram permission, but this is documentation/configuration rather than an executable scope request. — [dashboard/README.md:34-42](/Users/mandeep/src/onecommerce/dashboard/README.md:34)
- Meta’s current documentation distinguishes the Instagram API with Instagram Login, which uses `graph.instagram.com` and permissions such as `instagram_business_basic` and `instagram_business_manage_messages`, from the Facebook Graph/Instagram Messaging flow. — [Meta Instagram API changelog](https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/)
- Meta’s App Review guidance says reviewers test each requested permission/feature and can reject a permission they cannot exercise; it also says reviewer instructions and screen recordings should demonstrate each requested feature. — [Meta App Review introduction](https://developers.facebook.com/docs/resp-plat-initiatives/app-review/introduction)
- Meta’s current Graph documentation for the Facebook Graph Instagram messaging flow lists `instagram_manage_messages` for Instagram messaging and documents the `assigned_instagram_accounts` edge on `graph.facebook.com`. — [Instagram conversation messages reference](https://developers.facebook.com/docs/graph-api/reference/conversation/messages/), [assigned Instagram accounts reference](https://developers.facebook.com/docs/graph-api/reference/user/assigned_instagram_accounts/)
- The code’s OAuth/configured API family therefore appears aligned with the Facebook Graph/Instagram Messaging flow, not the Instagram Login flow, but the repository cannot verify the actual Meta Login Configuration. A configuration using only `instagram_business_manage_messages` or the Instagram Login product would be a likely mismatch. — [receiver/dist/server/index.js:36-63](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:36), [Meta Instagram API changelog](https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/)
- The public privacy page describes merchant-entered records, Instagram/WhatsApp identifiers and messages, encrypted provider credentials, optional AI processing, retention, and a deletion link. The page has no operator legal name, contact email, or concrete support URL. — [dashboard/web/privacy-policy.html:7-23](/Users/mandeep/src/onecommerce/dashboard/web/privacy-policy.html:7)
- The deletion form is `POST /api/data-deletion`; the handler requires URL-encoded form data, `confirm=on`, the `onecommerce_session` cookie, and the authenticated session owner, then deletes all stores for that owner and asks the receiver to delete Instagram/WhatsApp provider data when the relay is configured. — [dashboard/web/data-deletion.html:7-17](/Users/mandeep/src/onecommerce/dashboard/web/data-deletion.html:7), [dashboard/worker/index.js:23-39](/Users/mandeep/src/onecommerce/dashboard/worker/index.js:23)
- The repository contains no `signed_request` parsing and no route named for deauthorization/data deletion from Meta. The OAuth grant stores `tenant`, encrypted token, and account data, but not a Meta user ID that could be resolved from an incoming Meta deletion request. — [receiver/dist/server/index.js:87-124](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:87), [receiver/dist/server/index.js:171-191](/Users/mandeep/src/onecommerce/receiver/dist/server/index.js:171), [receiver/drizzle/0002_instagram_oauth.sql:8-24](/Users/mandeep/src/onecommerce/receiver/drizzle/0002_instagram_oauth.sql:8)
- Meta documentation says a published app needs a privacy policy URL and a data deletion URL with instructions or a callback; its Facebook Login guidance describes implementing a data deletion callback and providing a contact email. — [Meta app requirements](https://developers.facebook.com/docs/fundraiser-api/create-an-app/), [Meta data deletion guidance](https://developers.facebook.com/docs/facebook-login/overview/v2.1)
- Disconnecting Instagram deletes the local encrypted grant but explicitly does not revoke the organizer’s Meta consent. — [dashboard/README.md:40-42](/Users/mandeep/src/onecommerce/dashboard/README.md:40)

### Inferences

- Must fix: verify the Meta Login Configuration, product, API host, and exact permission names against the calls above before submission. For the current `graph.facebook.com`/`assigned_instagram_accounts` implementation, request only the basic account-discovery permission and Instagram messaging permission required by that flow; do not request content publishing, comments, ads, Page messaging, or WhatsApp permissions for an Instagram review unless they are separately reviewed.
- Must fix: provide a real deletion implementation that satisfies the selected Meta login product—either a correctly handled Meta callback (including signed request and account-to-tenant mapping) or an explicitly configured instruction URL whose instructions and contact method are complete. The current form is valid as a same-browser self-service deletion feature, but it is not evidence of a Meta callback.
- Must fix: add/configure a deauthorization callback if the selected Facebook Login for Business configuration requires one. Current code only redirects OAuth success/failure and does not process provider deauthorization.
- Should clean: replace “support channel provided by the OneCommerce operator” with an actual monitored email or support URL, and make retention/deletion behavior specific to Instagram messages, profile data, encrypted grants, queued data, and merchant-created records.
- Can leave: signed webhook verification, encrypted grants/queued messages, single-use OAuth state, and manual-only replies are positive review evidence. They should be demonstrated in the recording, not removed.

### Gaps

- The local repository cannot determine the permission checkbox values, App Review access level, business verification, linked Page state, test-user roles, or whether the deployed Meta app uses the old Facebook Graph flow or the newer Instagram Login product. These must be checked in Meta’s App Dashboard.
- The repository tests verify OAuth, encryption, webhook signatures, message queuing, and replies with synthetic fixtures; they do not exercise a live Meta login, a live reviewer account, or a real deletion callback. — [receiver/verify.mjs:43-98](/Users/mandeep/src/onecommerce/receiver/verify.mjs:43)

## Prioritized risk register and submission recommendation

### Takeaway

Green tests do not make the review surface ready. The highest risks are review access, permission/configuration mismatch, missing callback/deauthorization handling, and a privacy policy with no usable contact. Unrelated pages and demo content are mostly distracting rather than technically harmful, but they should be excluded from the review path.

### Cited Findings

- `RECEIVER_ORIGIN` is optional in `render.yaml`; when absent, the dashboard’s trial code falls back to `https://onecommerce-test-callback.victoriouscup8.chatgpt.site`. This is not the production receiver and could make the visible “Check connection” feature fail or point reviewers at an unintended external service. — [render.yaml:23-28](/Users/mandeep/src/onecommerce/render.yaml:23), [dashboard/worker/trial.js:1-3](/Users/mandeep/src/onecommerce/dashboard/worker/trial.js:1)
- The example environment file contains an intentionally placeholder callback `https://your-public-receiver.example/instagram/oauth/callback`; it is safe as an example but must not be copied into Meta App Settings. — [receiver/.env.example:1-10](/Users/mandeep/src/onecommerce/receiver/.env.example:1)
- No production secrets or access tokens were found in the tracked example files. Test fixtures use synthetic values such as `secret`, `approved`, and `never-return-this-token`; these are test data, not credentials. — [receiver/verify.mjs:43-75](/Users/mandeep/src/onecommerce/receiver/verify.mjs:43), [receiver/.env.example:1-18](/Users/mandeep/src/onecommerce/receiver/.env.example:1)
- Local route checks against the current dashboard bundle returned 200 for `/`, `/privacy-policy`, and `/data-deletion`; `/instagram/oauth/callback` is correctly not a dashboard route, and `/webhooks/meta` rejects an unauthenticated request. The actual receiver callback must be tested on the deployed receiver URL. — [dashboard/worker/index.js:134-151](/Users/mandeep/src/onecommerce/dashboard/worker/index.js:134)
- Focused verification passed: dashboard tests 9/9, receiver tests 4/4, `checks/meta.mjs` 1/1, and `git diff --check` produced no whitespace errors. These tests do not cover the remote deployment or Meta App Dashboard configuration. — [dashboard/test/](/Users/mandeep/src/onecommerce/dashboard/test), [receiver/verify.mjs](/Users/mandeep/src/onecommerce/receiver/verify.mjs), [checks/meta.mjs](/Users/mandeep/src/onecommerce/checks/meta.mjs)

### Inferences

- Must fix before submission:
  - Make `RECEIVER_ORIGIN` an explicitly set production secret and remove or fail closed on the external fallback before giving the reviewer the URL.
  - Give the reviewer a stable authenticated path or a stable anonymous review tenant, with a non-demo store, authorized Instagram professional test account, test sender, catalog SKU, and exact steps for receiving and manually replying to a DM.
  - Align the Meta product/configuration/permissions with the actual `graph.facebook.com` implementation; remove every unused permission from the App Review request.
  - Implement or correctly configure the Meta data-deletion and deauthorization callbacks, and add a real support contact to the privacy policy.
  - Ensure the deployed receiver URL, exact OAuth redirect URI, webhook URL, verify token, app secret, and dashboard origin are all mutually consistent and HTTPS in production. — [README.md:21-29](/Users/mandeep/src/onecommerce/README.md:21)
- Should clean before recording/submission:
  - Use a review-specific store or feature flag that emphasizes `Channels → Instagram` and `Inbox`, hides WhatsApp/Shopify/WooCommerce and the Meta test-secret form, and avoids opening Reports, Payments, AI, or unrelated commerce pages.
  - Avoid showing synthetic names, large fake order history, “Instagram promotion” expense data, “Mira Studio,” or demo labels in the primary review recording. They are harmless fixtures but can make the reviewer think the requested feature is a generic commerce/marketing product.
  - Add a visible footer or help link to the privacy and deletion pages so the reviewer can find them from `/`, even though the Meta App Settings can point directly to the public URLs.
- Can leave:
  - The core commerce pages, legacy code, Shopify/WooCommerce support, WhatsApp support, optional AI, and synthetic tests can remain in the product/repository if they are not included in the review tenant or requested permissions. They are not evidence of an Instagram permission violation by themselves.

### Gaps

- No live service URLs were supplied, so DNS, TLS, deployment version, response headers, actual public page rendering, Basic Auth behavior, and Meta callback reachability remain unverified.
- Meta’s permission and deletion requirements vary with the selected login/API product and can change. The local code supports the findings above, but the final submission must be checked against the current App Dashboard and the official documentation linked in this note.
