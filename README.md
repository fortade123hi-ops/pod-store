# ستايلك — Print-on-Demand Store (`pod-store`)

Arabic-first (RTL) print-on-demand e-commerce app: ready-made t-shirts & hoodies plus a custom design studio (upload artwork, add text, arrange on a live front/back mockup).

**Stack:** Next.js 16 (App Router, `cacheComponents`), React 19, TypeScript, Tailwind CSS v4, Supabase (Postgres + Auth + Storage), Konva/react-konva (design studio), Zod, lucide-react.

---

## Milestone 1 — Foundations (done)

- Next.js + TS + Tailwind scaffold, verified with a production build.
- SQL migrations (`0001`–`0005`) + development seed.
- Hand-written `types/database.ts` matching the schema (replace with CLI-generated types once the project exists).
- Typed Supabase clients: browser, server, admin (service-role), and session refresh via `proxy.ts`.
- Arabic RTL base layout: Cairo font, black/white + emerald theme, Header, mobile nav, Footer, floating WhatsApp button, skip link.
- Home page, Privacy Policy & Terms drafts, Arabic 404, placeholder routes for upcoming milestones.

## Milestone 2 — Ready-made catalog & product page (done)

- **Shop** (`/shop`): lists active ready-made and blank products from Supabase with colour-aware placeholders (or uploaded images), USD + approximate SYP prices, discount and sold-out badges. Filters by product kind (`?kind=ready_made|blank`) and category (`?category=<slug>`) via plain-link chips with live counts; invalid values are ignored; edge cases handled with `not-found.tsx`-style states. Filtering never redirects or throws for bad values; unknown values are ignored. Filters are loaded and read from `searchParams` inside suspense.
- **Product page** (`/product/[slug]`): statically prerendered per catalog slug, with colour gallery, accessible colour/size radios (out-of-stock combinations disabled), stock/low-stock/sold-out messages, quantity stepper clamped to stock, variant price overrides, USD + SYP display, add-to-cart, info cards, specs, breadcrumbs, related products and Product JSON-LD. Blank products show a "design in studio" CTA (`/studio?product=<slug>&color=<colorId>`) instead of add-to-cart.
- **Catalog layer** (`lib/catalog/`): cached reads (`getCatalog()` tagged `catalog`, invalidated later with `revalidateTag("catalog")` after admin edits), selectors, filters and labels. Reads use a cookie-less anon client so they work inside `"use cache"`.
- **Cart foundation** (`lib/cart/`): `localStorage` store (`stylek:cart:v1`) holding unified ready-made/custom lines; product page merges ready-made lines by variant and clamps quantities to stock. The full cart page is the next milestone.
- **Graceful unconfigured state**: without Supabase env vars the shop and product pages show "المتجر قيد التجهيز" instead of failing the build or crashing.
- Seed data ships without `product_images` rows, so placeholders are shown until real images are uploaded (admin milestone).

## Milestone 3 — Cart page & COD checkout (done)

- **Cart** (`/cart`): unified cart lines from `localStorage` (`stylek:cart:v1`, ready-made now + custom design lines later), per-line quantity stepper clamped to stock (and `MAX_ITEM_QUANTITY = 50`), inline remove, "clear cart" with an inline confirmation, unit/line totals with USD + approximate SYP, and a sticky summary (`aside`) with subtotal/shipping/total and a free-shipping progress bar or "eligible" banner that mirror the `place_order` shipping rule (free when a threshold is set and subtotal ≥ threshold, otherwise the flat fee). Header cart icon shows a live count badge (0 until hydrated, capped at "99+"). Empty state with shop/studio CTAs. When COD is off or store settings are unavailable, "إتمام الطلب" becomes a disabled button with an explanatory note + WhatsApp fallback.
- **Checkout** (`/checkout`): 3-step indicator, COD form (name, phone, city, address, optional notes) validated by shared Zod schemas (`lib/checkout/validation.ts`) with Arabic messages, inline errors wired via `aria-invalid` / `aria-describedby` and cleared as the field is edited, payment-method radio built from enabled providers, order summary, and a hidden `lines` field carrying only IDs/quantities/titles (never prices). On success the order snapshot is saved to `sessionStorage` (`stylek:receipt:v1`, 24h expiry), the cart is cleared, and the client soft-navigates to the confirmation page.
- **Confirmation** (`/checkout/success`): order number, status pill, payment method, date, item list with thumbnails/variant/unit/line totals, COD next steps, totals, delivery details and support links. Missing, corrupt or expired receipts show a friendly empty state. `robots: noindex` on cart/checkout/success.
- **Server-authoritative ordering**: `placeOrderAction` (`lib/checkout/actions.ts`) → `placeOrder` service (`lib/checkout/service.ts`, `server-only`) → `place_order` RPC. Prices, stock, shipping and totals come from Postgres; RPC errors are normalized and translated to Arabic in `lib/checkout/errors.ts` (stock shortage, invalid customer fields, unavailable payment method, invalid/empty cart, custom design/file issues, generic fallback). Successful orders call `revalidateTag("catalog", "max")` so stock is fresh on the next page view.
- **Provider abstraction** (`lib/checkout/providers/`): `CheckoutProvider` contract (`id`, `label`, `description`, `isEnabled(settings)`, `buildItems(lines)`, optional async `afterOrderCreated` for gateway redirects, `confirmationPath`). COD (`id: "cod"`) is the first implementation; future Stripe/local gateways register in `providers/index.ts` without changing the form or service.
- **Graceful states**: unconfigured Supabase, missing settings, COD disabled, insufficient stock and empty carts all render safe Arabic notices/actions instead of failing.
- **Key files**: `app/cart/page.tsx`, `app/checkout/page.tsx`, `app/checkout/success/page.tsx`, `components/cart/*`, `components/checkout/*`, `lib/cart/{totals,constants}.ts`, `lib/checkout/*`, `lib/orders/labels.ts`.

## Milestone 4 — Custom Design Studio (done)

- **Studio** (`/studio?product=<slug>&color=<colorId>`): picks a customizable blank product and colour (switchable in the workspace), with size, quantity, live price and stock from the catalog. Unconfigured Supabase, empty catalog, unknown product or non-blank product all render safe Arabic states.
- **Garment mockup**: a Konva stage (`600×720` logical units) draws the garment silhouette from the selected garment type and colour hex, with the printable area for the active side (front/back) outlined. Konva coordinates stay LTR internally; the Arabic UI around it is RTL.
- **Layers**: image upload (PNG/JPG, max 25 MB per file) and Arabic text layers (Cairo/Tahoma/Naskh, size 12–240, bold/italic, preset ink swatches + colour picker, alignment right/centre/left, up to 300 characters, default "نصك هنا"). Text renders with canvas bidi `direction="rtl"` both live and in the exported preview. Layers can be selected, dragged, scaled, rotated, duplicated, deleted and reordered; caps are 40 layers per side and 23 uploaded images in total. Front and back sides keep independent layers and can be toggled at any time.
- **Print-quality check**: each uploaded image is scored against the printable area's physical size (lower of horizontal/vertical DPI, 300 DPI target, below 150 DPI flagged `low`), shown per layer in the inspector/list, and low-resolution uploads raise a non-blocking warning banner (the design can still be added to cart).
- **Anonymous guest auth**: adding to cart calls `ensureStudioUser()` → `supabase.auth.signInAnonymously()` when there is no session, so guests get an `auth.uid()` for the owner-scoped storage paths and RLS (`{auth.uid()}/{design_id}/…`). Anonymous sign-ins must be enabled in the Supabase dashboard.
- **Add to cart / persistence** (`lib/studio/service.ts` → `submitDesign`): renders a `300×360` JPEG preview per used side offscreen (plain Konva, `PREVIEW_JPEG_QUALITY = 0.82`, ≤ 2 MB), uploads untouched originals to the private `design-assets` bucket and previews to the private `design-previews` bucket, then inserts a `designs` row (`status: submitted`, versioned `canvas_state` without object URLs or file blobs) and one `design_assets` row per original image (`quality: ok|low`, dimensions, filename). Returns a `CustomCartItem` manifest (design id, preview data URL for cart display, `design_snapshot`, and the `files` list of preview + original entries with bucket/path/mime/size/dimensions) that is stored in `localStorage` and consumed by checkout/`place_order`.
- **Checkout integration**: `place_order` validates the design ownership/non-empty canvas and the file manifest (preview in `design-previews`, originals registered in `design_assets` and stored in `design-assets`, max 25 files), snapshots the design into `order_items.design_snapshot` and writes `order_item_files`. Errors from the studio/upload path are mapped to Arabic messages.
- **Key files**: `app/studio/page.tsx`, `components/studio/*` (`StudioWorkspace`, `StudioCanvas`, `GarmentPicker`, `LayerList`, `LayerInspector`), `lib/studio/*` (`types`, `constants`, `canvas`, `garment`, `quality`, `preview`, `fonts`, `selectors`, `format`, `service`). Limits and preview settings mirror `supabase/migrations/0004_storage.sql`.

## Milestone 5 — Admin Dashboard (done)

- **Access control** (`/admin/login`): email + password sign-in via Supabase Auth. After signing in, the account is checked against the database (`public.is_admin()`, i.e. `profiles.role = 'admin'`); non-admin accounts are signed out again and shown "ليس لديك صلاحية الوصول إلى لوحة التحكم." Every admin page, layout and Server Action calls `requireAdminPage()` / `getAdminUser()` (`lib/admin/auth.ts`) before reading data or using the service-role client. Anonymous visitors to any `/admin/*` route are redirected to `/admin/login`; already-authenticated admins visiting the login page go straight to `/admin`. Admin routes are `robots: noindex`, have no storefront header/footer, and have their own error/not-found boundaries inside the admin shell.
- **Overview** (`/admin`): KPI cards (orders count, active products, total/out-of-stock/low-stock alerts), store-settings summary (exchange rate, shipping, free-shipping threshold, WhatsApp, COD), latest orders with status/payment badges and a low-stock list.
- **Orders** (`/admin/orders`, `/admin/orders/[id]`): list all COD orders with status tabs (`?status=<order_status>`) and search by order number, customer name or phone (`?q=`); invalid filters are ignored. Detail page shows customer/delivery info (with click-to-chat WhatsApp link), invoice summary (USD + approximate SYP), status/payment update form (`#order-status`, `#order-payment-status`, internal notes) using the `order_status` enum (`pending`, `confirmed`, `in_production`, `ready`, `shipped`, `delivered`, `cancelled`) and `payment_status` labels from `lib/orders/labels.ts`, plus product/custom-design inspection: the saved design snapshot (`OrderDesignSnapshot`) and all attached files grouped by role — preview images, original uploaded artwork and the high-resolution print file (`print-files`). Inline previews and forced-download links use short-lived signed URLs (1h TTL) generated with the service-role client, deduplicated per bucket/path/mode (inline `signed_url` + `download_url` with `download` disposition, `print_file_signed_url`/`print_file_download_url`).
- **Products & inventory** (`/admin/products`, `/admin/products/new`, `/admin/products/[id]`): searchable/filterable product table with kind/stock status; create & edit ready-made and blank products (title, auto-suggested slug, category, kind, garment type, base price, compare-at price, description, tags, optional print file path, featured/active flags, `image_url`); on the edit page manage colours (name, hex with normalisation, optional colour image path, sort order, active), variants (stock quantity, price override, SKU, active flag, inline add + bulk save, remove), product images (`storage_path`, `alt`, `sort_order`) and delete a product permanently (cascades colours/variants/images after confirmation).
- **Store settings** (`/admin/settings`): update store name, USD→SYP exchange rate, shipping fee, free-shipping threshold, WhatsApp number, contact email/phone and COD enabled flag with Zod validation (Arabic inline errors). Amounts are stored as integer USD cents; empty free-shipping threshold clears the free-shipping rule.
- **Cache invalidation**: every admin mutation (orders, products, colours, variants, images, settings) calls `revalidateTag(CATALOG_CACHE_TAG, "max")` plus `revalidatePath` for the affected admin/storefront routes, so the storefront reflects catalog and settings changes immediately.
- **Shared helpers**: `lib/admin/{auth,queries,product-actions,order-actions,settings-actions,auth-actions,validation,format,types,styles}.ts`, `components/admin/*` (plain `<img>` for signed previews since `next/image` cannot optimise signed Supabase URLs).
- **Key files**: `app/admin/layout.tsx`, `app/admin/login/page.tsx`, `app/admin/(dashboard)/{layout,error,not-found,page,orders/page,orders/[id]/page,products/page,products/new/page,products/[id]/page,settings/page}.tsx`, `components/admin/*`, `lib/admin/*`.

## Launch polish — Contact, WhatsApp & direct image upload (done)

- **Contact page** (`/contact`): full Arabic RTL contact page showing direct channels resolved from live `store_settings` first (`whatsapp_number`, `contact_phone`, `contact_email`) with `NEXT_PUBLIC_WHATSAPP_NUMBER` / `NEXT_PUBLIC_CONTACT_EMAIL` / `NEXT_PUBLIC_CONTACT_PHONE` as env fallback; the WhatsApp CTA opens `wa.me` with a prefilled message, the phone number is a `tel:` link, and the email link only appears when configured. The form (`components/contact/ContactForm.tsx`) uses a React 19 `useActionState` server action (`lib/contact/actions.ts` → `submitContactMessageAction`) validated with Zod 4 (`lib/contact/validation.ts`: name 2–100, optional email format, optional phone, optional subject ≤150, message 5–5000), with inline Arabic errors wired via `aria-invalid`/`aria-describedby`, a 5000-character counter, a success alert, and reset after success. Valid submissions insert into `contact_messages` with `status: "new"` via the public client (RLS allows inserts only); messages are stored in the database for follow-up (there is no admin inbox screen yet).
- **Direct product image upload** (`/admin/products/[id]`): the "add image" form now accepts a real file input (`image`) for PNG, JPEG, WebP or AVIF up to 4 MB, with a client-side type/size check and a local `URL.createObjectURL` preview (filename and size shown) before submitting. The server action `uploadProductImageAction` (`lib/admin/product-actions.ts`) verifies the admin session, checks declared MIME against magic bytes (`detectProductImageMime`), generates the path server-side as `products/{productId}/{uuid}.{ext}`, uploads to the public `product-images` bucket with a long cache header, then inserts the `product_images` row; a failed insert removes the freshly uploaded object. `next.config.ts` raises `experimental.serverActions.bodySizeLimit` to `6mb`, and the file cap is 4 MB so uploads also fit inside Vercel Functions' 4.5 MB request-body limit (the `product-images` bucket itself allows 5 MB). Deleting an image (or deleting the whole product) now also best-effort removes its backing storage object(s) under `products/{productId}/` when no other row references the path. The edit form still supports saving manual `storage_path`/`alt`/`sort_order` values.
- **Live configuration**: store settings in Supabase hold the store WhatsApp/contact phone, USD shipping fee, free-shipping threshold and SYP exchange rate; `.env.local` holds the matching public fallbacks. Real catalog photos are still to be uploaded by the store owner; without `product_images` rows the storefront shows colour-aware placeholders.

All planned build milestones (1–5) and launch polish are complete.

---

## Quick start

```bash
npm install
# 1. Create .env.local from .env.example and fill in values
# 2. Run the Supabase setup below
npm run dev
```

Open http://localhost:3000. The marketing pages render even before Supabase is configured; once env vars exist, `proxy.ts` refreshes auth sessions on every request.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start dev server |
| `npm run build` | Production build |
| `npm run start` | Serve production build |
| `npm run lint` | ESLint |

---

## Deploy on Render (free tier)

The live store runs on Render as a **Web Service** built from the public GitHub repo `fortade123hi-ops/pod-store` (no Git provider integration needed — use *Public Git Repository*).

- **URL:** `https://stylek-store.onrender.com`
- **Region / runtime:** Frankfurt (EU Central) · Node · Free instance (0.1 CPU / 512 MB, spins down after 15 min idle → first request may take ~30–50 s)
- **Build command:** `npm ci && npm run build`
- **Start command:** `npm run start`
- **Node version:** Render's default (Node 24 worked; `next` requires ≥ 20.9)

Environment variables to set in *Render → Environment* before the first build (values come from `.env.local`; never commit them):

| Key | Notes |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | server-only secret |
| `NEXT_PUBLIC_SITE_URL` | `https://stylek-store.onrender.com` (used in metadata/OG URLs) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | digits only for `wa.me` |
| `NEXT_PUBLIC_CONTACT_PHONE` / `NEXT_PUBLIC_CONTACT_EMAIL` | footer/contact fallbacks |
| `MCP_API_KEY` | server-only secret for `/api/mcp` (see below); set it before using MCP clients |
| `TELEGRAM_BOT_TOKEN` | server-only secret from @BotFather for the MCP Telegram tools |
| `TELEGRAM_CHAT_ID` | numeric owner/group chat id that receives Telegram reports and messages |
| `REPORT_CRON_KEY` | server-only secret for `POST /api/reports/telegram`; stored as a GitHub Actions repository secret of the same name |

`NEXT_PUBLIC_*` values are inlined at build time, so changing them requires a manual redeploy. Because the service uses the Public Git Repository source, new commits are not auto-deployed — trigger *Manual Deploy → Deploy latest commit* in the Render dashboard after pushing. The free instance sleeps after 15 minutes of inactivity (first request can take 30–50 s and may briefly answer 502/503); the uptime workflow below keeps it warm as a stopgap, but upgrading to the $7/mo Starter plan is still the recommended fix so the store never sleeps. `vercel.json` / `.vercelignore` are leftovers and harmless here.

---

## Backups & disaster recovery

The repository is **public**, so only GPG-encrypted backups are ever uploaded. Never commit a decrypted backup, database dump, Storage file, backup passphrase or `SUPABASE_DB_URL`.

### How backups work

`.github/workflows/backup.yml` (**Encrypted nightly backup**, `workflow_dispatch` enabled) runs every day at **02:00 Damascus time (23:00 UTC)**. It:

1. Dumps the `public` schema with `pg_dump` 17 (custom format, no owner/privileges) from `SUPABASE_DB_URL` (Supabase session pooler, SSL required).
2. Exports `auth.users` and `auth.identities` to JSON with `psql` (accounts are not part of the `public` schema dump).
3. Downloads every object from all Storage buckets (`design-assets`, `design-previews`, `print-files`, `product-images`, `studio-patterns`) with `scripts/backup/download_storage.py`, via the service-role Storage API. It writes `storage_manifest.json` (bucket counts, byte sizes, object paths, SHA-256 and size per object) and `SHA256SUMS` for every archived file (including the database dump and auth exports).
4. Creates a `.tar.gz` archive, encrypts it with GPG symmetric **AES-256 / SHA-512** using `BACKUP_ENCRYPTION_KEY`, verifies the encrypted file can be decrypted and matches the archive hash, deletes all plaintext working files, and uploads only:
   - `stylek-backup-<UTC timestamp>.tar.gz.gpg`
   - `stylek-backup-<UTC timestamp>.tar.gz.gpg.sha256`
5. Keeps the artifact for **90 days**. Workflow logs and step summaries contain only counts and byte sizes — no object paths, row data, emails, tokens or passphrases.

### Required GitHub Actions secrets

Configure under *GitHub repo → Settings → Secrets and variables → Actions*:

| Secret | Purpose |
| --- | --- |
| `SUPABASE_DB_URL` | Supabase **session pooler** connection URI (`postgresql://postgres.<ref>:<password>@<region>.pooler.supabase.com:5432/postgres?sslmode=require`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key used only to list/download Storage objects |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL for the Storage API |
| `BACKUP_ENCRYPTION_KEY` | Long random passphrase for GPG symmetric encryption |
| `REPORT_CRON_KEY` | Already used by the daily Telegram report workflow |

Keep the backup passphrase in a password manager or another offline location **outside this repository**. Without it, an artifact cannot be decrypted. Rotating the passphrase only affects future backups; old artifacts still need the old passphrase.

Generate a passphrase locally (for example `python -c "import secrets; print(secrets.token_urlsafe(48))"`), paste it into the GitHub secret, and store the same value in your password manager. Do not echo it into shell history or logs.

### Restore procedure (tested)

Restore into a **new** Supabase project or a temporary local PostgreSQL 17 database, never over the live project while diagnosing. The archive contains `database.dump`, `auth_users.json`, `auth_identities.json`, `storage_manifest.json`, `SHA256SUMS` and the five Storage bucket folders.

1. **Download the artifact** from *Actions → Encrypted nightly backup → latest run → Artifacts* and verify the encrypted file checksum:
   ```bash
   sha256sum -c stylek-backup-<timestamp>.tar.gz.gpg.sha256
   ```
2. **Decrypt** with GPG (read the passphrase from your password manager or a local file, never put it on the command line):
   ```bash
   gpg --batch --yes --pinentry-mode loopback --passphrase-file /path/to/backup-key.txt \
     --output stylek-backup.tar.gz --decrypt stylek-backup-<timestamp>.tar.gz.gpg
   ```
3. **Extract and verify every archived file**:
   ```bash
   mkdir restore && tar -xzf stylek-backup.tar.gz -C restore
   (cd restore && sha256sum -c SHA256SUMS)
   ```
4. **Restore the `public` schema** into a fresh PostgreSQL 17 database. On a new Supabase project, make sure the `auth` schema, `auth.users`, `auth.identities`, `auth.uid()` and the `anon` / `authenticated` / `service_role` roles exist (they do in a normal Supabase project), then run:
   ```bash
   pg_restore --no-owner --no-privileges --dbname "$TARGET_DATABASE_URL" restore/database.dump
   ```
   On a blank local PostgreSQL cluster, pre-create a small `auth` stub (users referenced by FKs, `auth.uid()`) and the `anon` / `authenticated` / `service_role` roles first; the `schema "public" already exists` notice is harmless when restoring over an existing `public` schema. The dump does **not** include Storage objects or Supabase's own `auth` tables — those are supplied by the JSON exports and bucket folders.
5. **Restore accounts** from `auth_users.json` / `auth_identities.json` when recovering to a new Supabase project (for example via the Admin API or SQL against the new project's `auth` schema, preserving UUIDs so `profiles`, `orders`, `designs` and Storage paths remain linked). Re-check admin role rows in `profiles` afterwards.
6. **Restore Storage objects** listed in `storage_manifest.json` (the bucket folders mirror the object keys; `print-files`, `product-images` and `studio-patterns` may be empty). Upload each object back to its original bucket/path and verify its SHA-256 against the manifest. Re-apply `0004_storage.sql` bucket policies if the project was rebuilt from scratch.
7. **Verify**: compare table row counts, enums, functions (`place_order`, `is_admin`, `handle_new_user`, `set_updated_at`), constraints (including `orders_tracking_number_check`), indexes, RLS policies and triggers against the source project. A December 2026 restore test of the live data restored all 16 `public` tables, 4 functions, 13 enums, 39 RLS policies and 10 triggers with matching counts, and all 14 archive checksums matched.

After a restore, run the migrations that are newer than the dump (if any), regenerate types if needed, and point Render's `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` at the recovered project.

### Monthly restore drill reminder

`.github/workflows/restore-reminder.yml` (**Monthly restore drill reminder**, `workflow_dispatch` enabled) runs on the **1st of every month at 06:00 UTC (09:00 Damascus)**. It sends a Telegram message with the restore checklist above using the same `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` repository secrets as the uptime workflow. If either secret is missing or Telegram is unreachable the workflow logs it and exits successfully — a reminder failure never breaks anything.

The goal is a **real restore test at least once a month** into a throwaway Supabase project or temporary local PostgreSQL 17 database — not just checking that the nightly backup workflow is green. Log each drill in this table (this repository is public: never put secrets, archive passphrases or real customer data here):

| Month | Archive tested | Encrypted checksum verified | Archive `SHA256SUMS` | Row counts match | Storage objects verified | Restore duration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12 | `stylek-backup-<timestamp>.tar.gz.gpg` | ✅ | 14/14 ✅ | ✅ 16 tables | ✅ 5 buckets | — | Initial documented restore test (see step 7 above). Copy this row for each new drill. |

---

## Security & operations

### Rate limiting

Public forms and auth endpoints are protected by DB-backed fixed-window rate limiting (`supabase/migrations/0010_rate_limits.sql`, helper `lib/security/rate-limit.ts`). Each check calls the `consume_rate_limit(p_bucket, p_identifier, p_limit, p_window_seconds)` RPC (SECURITY DEFINER) against `public.rate_limits`; the table has RLS enabled, no privileges for `anon`/`authenticated`, and `service_role` only. Identifiers (client IP, phone, email, order number) are HMAC-SHA256 hashed with a server-only pepper (`RATE_LIMIT_SALT`, falling back to `SUPABASE_SERVICE_ROLE_KEY`) before they reach the database, so raw personal data is never stored in `rate_limits`. Old rows are purged opportunistically by the RPC. The limiter is best-effort and **fails open**: if the RPC or Supabase is unavailable, the request proceeds and only the bucket name + error code are logged.

| Endpoint / action | Bucket(s) | Limit |
| --- | --- | --- |
| Checkout (`placeOrderAction`) | `checkout_ip` / `checkout_phone` | 10 / 10 min per IP, 5 / 30 min per phone |
| Contact form | `contact_ip` / `contact_email` | 5 / 10 min per IP, 3 / 30 min per email |
| Product reviews | `review_ip` | 5 / 10 min per IP |
| Order tracking | `track_ip` / `track_order` | 10 / 10 min per IP, 10 / 15 min per order number |
| Admin login | `admin_login_ip` / `admin_login_email` | 10 / 15 min per IP, 8 / 15 min per email |
| Admin TOTP verification / enrollment | `admin_mfa_ip` / `admin_mfa_user` | 12 / 15 min per IP, 10 / 15 min per account |
| Browser error reports (`/api/errors/client`) | `client_error_ip` | 8 / 10 min per IP |
| MCP auth failures (`/api/mcp`) | `mcp_auth_fail_ip` | 20 / 10 min per IP |
| Report auth failures (`/api/reports/telegram`) | `report_auth_fail_ip` | 20 / 10 min per IP |
| Analytics ingest (`/api/analytics/events`) | `analytics_ip` | 240 / min per IP |

Exceeding a limit shows an Arabic "too many attempts" message on forms (returned as a normal action error, so valid submissions below the threshold still work). `/api/mcp` and `/api/reports/telegram` answer invalid keys with `401` until the IP threshold, then `429` with `Retry-After` and `WWW-Authenticate`; valid keys (and unconfigured `503` responses) are never rate limited. The client IP comes from Cloudflare's single-value `CF-Connecting-IP` header (Cloudflare fronts Render in production); when it is absent, the right-most `X-Forwarded-For` entry and then `X-Real-IP` are used as fallbacks.

### Audit log

All admin dashboard and MCP write operations are recorded in `public.admin_audit_log` (`supabase/migrations/0011_admin_audit_log.sql`) — actor (`admin` or `mcp`, name/email/id), action, entity type/id, short summary and time. Writes go through `lib/admin/audit.ts` (`recordAdminAudit` / `recordMcpAudit`) after the mutation succeeds; the insert is best-effort and non-blocking, and a failure is only logged, never returned to the user. Failed or unauthorized mutations are not logged.

The table has RLS enabled and no `anon`/`authenticated` privileges (service role only). Read it newest-first at **`/admin/audit`** (`سجل النشاط` in the admin sidebar), 50 entries per page; the page requires an admin session like every other `/admin` page. Covered actions:

- Products: create, update, delete; colours save/delete; variants save/add; product image save/upload/delete.
- Orders: status/payment/notes update, deposit verification.
- Reviews: approve, reject, delete.
- Store settings update; studio pattern create/update/delete.
- Admin account security: two-factor authentication enabled/disabled (`admin.mfa_enable`, `admin.mfa_disable`).
- MCP mutations (`mcp.` prefix): product create/update, colour save, variant add/update, product image upload/delete, order update, settings update, contact-message update.

### Admin two-factor authentication (TOTP)

Two-factor authentication is **optional** and managed from **`/admin/security`** (`الأمان` in the admin sidebar, `app/admin/(dashboard)/security/page.tsx` + `components/admin/MfaPanel.tsx` + `lib/admin/mfa-actions.ts`), backed by Supabase Auth MFA (TOTP authenticator apps such as Google Authenticator, Authy or 1Password).

- **Enabling:** start enrollment → scan the QR code or enter the manual secret → enter the first 6-digit code to confirm. The factor only becomes active after that first valid code; abandoned enrollments are cleaned up. Enabling/disabling records `admin.mfa_enable` / `admin.mfa_disable` in the audit log and sends a Telegram notification.
- **Signing in:** `loginAction` checks the account for verified factors. If none exist, email + password logs in to `/admin` exactly as before. If a verified factor exists, password login returns `mfa_required` and `AdminLoginForm` shows the 6-digit code step (`verifyMfaLoginAction` creates a fresh challenge on every attempt, rate-limited by IP and account). Reloading the login page while an `aal1` session is waiting shows the same code step; "العودة لتسجيل الدخول" signs the half-authenticated session out.
- **Enforcement:** `getAdminUser()` (used by every admin page and Server Action) returns `null` when the account has a verified factor but the session is still `aal1`, so a password-only session cannot reach `/admin/*`. After successful TOTP verification Supabase promotes the session to `aal2` and signs out other sessions.
- **Disabling:** only possible from an `aal2` admin session; the account returns to password-only login.
- **Lost authenticator:** keep the manual setup secret in a password manager or enroll a second device. If the authenticator is lost, reset the factor in Supabase Dashboard → Authentication → Users (or the user's Factors) and sign in again. No new environment variables or external accounts are required.

### Security headers

`next.config.ts` disables `X-Powered-By` (`poweredByHeader: false`) and adds on every route (`/:path*`):

| Header | Value |
| --- | --- |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |

### Uptime monitoring & keep-warm

- **Health endpoint:** `GET /api/health` (`app/api/health/route.ts`) — lightweight, touches no database or secret, returns `Cache-Control: no-store` and `{ "ok": true, "service": "stylek-store", "timestamp": "..." }`.
- **Workflow:** `.github/workflows/uptime.yml` runs every 10 minutes (and on demand from the Actions tab). It calls `/api/health` with up to 3 attempts (~4 minutes) so a Render cold start or a short restart is not reported as downtime on its own.
- **Keep-warm:** the 10-minute schedule keeps the free Render instance from spinning down after its 15-minute idle timeout. This is a stopgap only — GitHub can delay scheduled runs — the durable fix is the Render Starter plan (always on).
- **Alerts:** when the status changes UP → DOWN or DOWN → UP, the workflow sends an Arabic Telegram message to `TELEGRAM_CHAT_ID` via `TELEGRAM_BOT_TOKEN`. Add both as GitHub repository secrets (*Settings → Secrets and variables → Actions*) with the same values as the Render env vars. If they are missing the check still runs and a DOWN run fails (visible in the Actions tab and GitHub notifications); it just skips Telegram.
- **Status memory:** the last UP/DOWN state is kept in a tiny GitHub Actions cache entry (`uptime-state-*`). If the cache is evicted, the next run starts from `UNKNOWN` and only alerts if the site is down.

### Error alerting

Unhandled errors are reported to the owner's Telegram chat without any external account or new environment variables (uses the existing `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID`; when they are not set, alerting is a silent no-op):

- **Server errors:** root `instrumentation.ts` exports `onRequestError`, which calls `handleRequestError()` (`lib/observability/errors.ts`). Next.js control-flow exceptions (`NEXT_REDIRECT`, `NEXT_NOT_FOUND`, `NEXT_HTTP_ERROR_FALLBACK`, `DYNAMIC_SERVER_USAGE`, prerender bailouts, hanging-promise rejections, aborted requests) are ignored so redirects and normal rendering never trigger alerts.
- **Browser errors:** `app/error.tsx` (storefront/root routes), `app/admin/(dashboard)/error.tsx` (admin pages) and `app/global-error.tsx` (root layout, renders its own `<html lang="ar" dir="rtl">` document) show Arabic RTL fallbacks with an **إعادة المحاولة** (`retry()`) button and report the error via `reportClientError()` → `POST /api/errors/client`. That endpoint validates a tiny JSON body with Zod, rate-limits per IP (`client_error_ip`) and always answers `204`, so a failed report never affects the page.
- **Sanitised + throttled:** alerts include only source (server/browser), HTTP method, path without query string, route template, route type, digest and a message stripped of emails, URLs with query strings, JWTs, tokens and long identifiers. No headers, cookies, request bodies, form values or IP addresses are sent. Identical errors are deduplicated for 5 minutes and at most 8 alerts are sent per 10 minutes per server process.
- **Best-effort:** both paths run through `reportErrorAlert()`, which uses a 6 s timeout and catches every error — Telegram being down can never break a page, checkout, admin action or MCP tool. Delivery failures are logged as `[observability] ...`.

### SEO, link sharing & structured data

All absolute URLs come from `NEXT_PUBLIC_SITE_URL` (helper `getSiteUrl()` in `lib/constants.ts`, shared builders in `lib/seo.ts`), so metadata, sitemap and JSON-LD stay on the live origin.

| Piece | Where | Notes |
| --- | --- | --- |
| `robots.txt` | `app/robots.ts` | Allows the storefront; disallows `/admin`, `/api/`, `/cart`, `/checkout`, `/login`, `/track`; points to the sitemap. |
| `sitemap.xml` | `app/sitemap.ts` | Static pages + every active product, cached (`"use cache"`, `cacheLife("hours")`) with the catalog tag so publishing a product refreshes it. |
| Web manifest + icons | `app/manifest.ts`, `public/icons/*`, `app/apple-icon.png` | Arabic RTL install metadata, PNG 192/512 + maskable 512 icons and a 180×180 Apple touch icon. |
| Social share image | `public/og-image.png` | Static 1200×630 branded card with the Arabic tagline (Cairo font), used as the Open Graph/Twitter image fallback on every page. Product pages use the product photo when one exists. |
| Page metadata | `app/layout.tsx` + each storefront `page.tsx` | Canonical URL per public page, per-page Open Graph/Twitter tags, `noindex` on cart, checkout, login, track-related private pages and the whole admin area. |
| JSON-LD | `app/(storefront)/layout.tsx`, `components/product/ProductView.tsx` | `Organization` + `WebSite` graph site-wide, `Product` (price, availability, approved reviews/ratings) and `BreadcrumbList` on product pages — serialised with `serializeJsonLd()` to prevent script breakout. |

Run `npx tsc --noEmit`, `npm run lint` and `npm run build`, then confirm the build route table lists `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest` and `/apple-icon.png`.

### Analytics & funnel tracking

First-party, cookieless analytics with **no personal data and no third-party scripts** (migration `0012_analytics_events.sql`).

- **Events:** `page_view`, `product_view`, `add_to_cart`, `begin_checkout`, `order_placed`. The browser tracker (`lib/analytics/client.ts`, `components/analytics/AnalyticsProvider.tsx`) sends the first four; `order_placed` is written only by the server after `place_order` succeeds (`lib/checkout/actions.ts` → `recordOrderPlacedEvent`), with a unique `order_id` index (`ON CONFLICT DO NOTHING`) so retries cannot inflate it.
- **Privacy:** random 32-char visitor/session ids live in `localStorage`/`sessionStorage` (no cookies, no fingerprinting, no PII); the raw User-Agent is reduced to a coarse device class (`mobile`/`tablet`/`desktop`) before insert; IP addresses are only HMAC-hashed for rate limiting and never stored in `analytics_events`. `Do Not Track` disables tracking. See the privacy policy section «إحصاءات الزيارات والتحليلات».
- **Ingestion:** `POST /api/analytics/events` (`app/api/analytics/events/route.ts`) accepts one JSON event ≤ 4 KB, validates it strictly with Zod (`lib/analytics/schema.ts`, `order_placed` rejected from browsers), rate-limits by IP (`analytics_ip`, 240/min, fails open) and is best-effort: failures only log an error code and never block browsing or checkout. The table has RLS enabled with no `anon`/`authenticated` privileges (service role only).
- **Admin dashboard:** **`/admin/analytics`** (`التحليلات` in the sidebar, 7/30-day toggle) shows unique-session funnel counts + step conversion, top viewed/added products, traffic sources (referrer/UTM), device split and daily activity. Read-only; requires an admin session.

Apply `supabase/migrations/0012_analytics_events.sql` in the Supabase SQL editor before deploying the code that uses it.

### Conversion & trust on product pages

- **WhatsApp order button:** `components/product/ProductPurchase.tsx` shows a WhatsApp CTA beside the buy button (for both ready-made and designable products) with a prefilled message including the product title, selected colour/size/quantity and canonical product URL. The number comes from `store_settings.whatsapp_number` via `getSupportWhatsAppNumber()` with `NEXT_PUBLIC_WHATSAPP_NUMBER` as fallback; the button is hidden when neither is configured.
- **Delivery, payment & returns summary:** a compact card under the buy button states Aleppo-only delivery within 7 days, shipping fee / free-shipping threshold derived live from `store_settings`, cash on delivery, and the returns rule (ready-made 1 day, custom non-returnable after receipt except defects reported within 48 hours with photos), linking to `/terms`.
- **Reviews & ratings:** approved reviews remain in the `#product-reviews` section with average rating; when reviews exist, a star summary near the title links to that section and feeds `aggregateRating` / `Review` JSON-LD. Related products stay in «قد يعجبك أيضاً».

### Mobile performance & accessibility

- **Brand contrast:** theme tokens in `app/globals.css` use emerald-700 (`--brand: #047857`, `--brand-hover: #065f46`, also `--ring` and `--success`) so white-on-brand text and `text-brand` on white/`bg-brand-soft` surfaces pass WCAG AA; `--warning` uses amber-700 (`#b45309`) for light surfaces. The dark hero badge on the home page uses `bg-brand/20 text-brand-soft` instead of brand-coloured text on a dark background.
- **Lazy studio workspace:** `components/studio/StudioLoader.tsx` loads `StudioWorkspace` with `next/dynamic` (`ssr: false`, `StudioSkeleton` fallback). The `/studio` route HTML ships only the shell and a small loader chunk, so storefront links that prefetch `/studio` no longer download the workspace, editor panels, Zod or Supabase up front.
- **Split studio schema and persistence:** the Zod snapshot schema lives in `lib/studio/schema.ts`; `lib/studio/canvas.ts` stays Zod-free for interactive editing, and `lib/studio/service.ts` (Supabase auth/uploads + snapshot validation) is imported dynamically only when the visitor adds a design to the cart. `lib/studio/preview.ts` is already loaded on demand for preview downloads.
- **Deferred Konva canvas:** `components/studio/StudioCanvasHost.tsx` waits for the placeholder to approach the viewport (`IntersectionObserver`) or for the workspace to need the canvas (`eager`: layers present, a layer selected, patterns open, preview download or submit) before running `import("@/components/studio/StudioCanvas")`. Loading, chunk-load failure and retry/reload states are unchanged, and Konva/react-konva are not part of the route's initial JavaScript.
- **Checks:** run Lighthouse mobile on `/`, a product page and `/studio`, then verify `npx tsc --noEmit`, `npm run lint` and `npm run build`; confirm `/studio` HTML/network does not request the workspace or Konva chunks until needed.

---

## MCP server (manage the store from AI apps)

The store exposes a stateless [Model Context Protocol](https://modelcontextprotocol.io) endpoint over Streamable HTTP so AI apps (Claude Desktop, Cursor, …) can read and manage the live store.

- **URL:** `https://stylek-store.onrender.com/api/mcp` (locally `http://localhost:3000/api/mcp`)
- **Transport:** Streamable HTTP, `POST` only, plain JSON responses (`enableJsonResponse`); `GET`/`DELETE` return `405 Method Not Allowed` with `Allow: POST`. Stateless: a fresh MCP server + transport is created per request (no sessions, no sticky-session requirement).
- **Auth:** shared secret from the server-only `MCP_API_KEY` env var. Send it as `Authorization: Bearer <key>` (preferred), `x-api-key: <key>`, or `?key=<key>` for clients that can only take a URL. Missing/wrong key → `401`; `MCP_API_KEY` unset → `503`. Keys are compared in constant time (SHA-256 + `timingSafeEqual`).
- **Implementation:** `app/api/mcp/route.ts` (HTTP + auth gate) → `lib/mcp/server.ts` (tool registry, Zod input schemas) → `lib/mcp/store.ts` (Supabase service-role reads/writes) → `lib/mcp/helpers.ts` (money/validation/image helpers) and `lib/mcp/auth.ts`. Uses `@modelcontextprotocol/sdk` (`McpServer` + `WebStandardStreamableHTTPServerTransport`). Validation mirrors the admin dashboard (`lib/admin/validation.ts`), and every write calls `revalidateTag("catalog", "max")` plus the relevant `revalidatePath`, so the storefront and admin dashboard update immediately.

### Tools

Money inputs are **USD decimal amounts** (e.g. `15.5`, max 2 decimals); outputs include both `*_usd` and integer `*_cents`.

| Tool | Kind | What it does |
| --- | --- | --- |
| `get_store_overview` | read | Settings summary, product/stock/low-stock counts, order counts by status, 5 newest orders, contact-message counts |
| `list_products` | read | All products (active + inactive) with stock/colour/variant/image rollups and cover image URL; filters: `search`, `is_active`, `is_featured`, `kind`, `garment_type`, `category_id`, `limit` |
| `get_product` | read | One product with colours, variants (stock, price override, effective price), images and categories; by `product_id` or `slug` |
| `list_categories` | read | Category ids/names/slugs for `category_id` |
| `create_product` | write | Create a product (`title`, `slug`, `kind`, `garment_type`, `base_price_usd`, optional category/description/compare-at/tags/flags) |
| `update_product` | write | Edit any product fields / prices / tags / featured & active flags; `null` clears optional fields |
| `add_product_color` | write | Add a colour (name, hex normalised, optional image path, sort order, active) |
| `add_variant` | write | Add a colour+size variant with stock, optional price override and SKU |
| `update_variant` | write | Update stock quantity, price override (`null` = use base price), SKU or active flag |
| `add_product_image` | write | Upload an image from base64/data-URL (PNG/JPEG/WebP/AVIF, ≤ 4 MB decoded, magic bytes verified) to the public `product-images` bucket |
| `delete_product_image` | write | Delete an image row and its stored object (destructive) |
| `list_orders` | read | Orders newest-first with `status`, `payment_status`, `search`, `limit` filters and per-status counts across all orders |
| `get_order` | read | One order with items, custom-design files and 1-hour signed URLs; by `order_id` or `order_number` |
| `update_order` | write | Change `status`, `payment_status` and/or `admin_notes` |
| `get_settings` | read | Store name, exchange rate, shipping fee, free-shipping threshold, COD flag, WhatsApp/contact details |
| `update_settings` | write | Update settings; `null`/empty clears optional fields |
| `list_contact_messages` | read | Contact-form messages newest-first with status counts; optional `status`, `limit` |
| `update_contact_message` | write | Set a message's status to `new`, `read` or `archived` |
| `get_telegram_status` | read | Whether Telegram is configured + verifies the bot token with `getMe` (never returns the token) |
| `get_store_health` | read | Checks home + shop pages (HTTP status, response time) and database connectivity → `ok`, `degraded` or `down` |
| `send_telegram_report` | write | Builds the store report (site health, orders/revenue, low stock, new messages) and sends it to the owner's Telegram chat (`language`: `ar` default or `en`) |
| `send_telegram_message` | write | Sends a custom message (max 4096 chars, HTML or plain text) to the owner's configured Telegram chat |

### Telegram integration

The Telegram tools use the Bot API directly (`lib/telegram/client.ts`, `lib/telegram/report.ts`) and are configured with two server-only Render environment variables:

- `TELEGRAM_BOT_TOKEN` — token from [@BotFather](https://t.me/BotFather) (`/newbot`). Keep it secret; revoke/regenerate with `/revoke` if leaked.
- `TELEGRAM_CHAT_ID` — numeric chat id that receives the messages. Send any message to the bot, then open `https://api.telegram.org/bot<token>/getUpdates` and copy `message.chat.id` (or use @userinfobot). For a group, add the bot to the group and use the negative group id.

When either variable is missing, the Telegram tools return a clear "not configured" error while every other MCP tool keeps working. Tokens are never logged or returned in tool output. `send_telegram_report` checks the live site and database in parallel and formats the result as Arabic (default) or English Telegram HTML.

#### Automatic reports and instant alerts

- **Daily report:** `.github/workflows/telegram-daily-report.yml` runs every day at **18:00 UTC (21:00 Damascus)** (and on demand from the GitHub *Actions* tab). It `POST`s to `/api/reports/telegram` with `Authorization: Bearer ${{ secrets.REPORT_CRON_KEY }}`; the endpoint builds the same report as `send_telegram_report` and sends it to `TELEGRAM_CHAT_ID`. Add `REPORT_CRON_KEY` as a GitHub repository secret (*Settings → Secrets and variables → Actions*) with the same value as the Render env var. Optional body: `{ "language": "ar" | "en" }`. GitHub may start scheduled runs a few minutes late, and disables schedules in public repos after 60 days without repository activity (re-enable from the Actions tab).
- **Instant new-order alert:** `placeOrderAction` (`lib/checkout/actions.ts`) calls `notifyNewOrder` after a successful order — order number, customer, phone, city, notes, total, items, and any variants for those products that dropped to ≤ 5 in stock.
- **Instant contact-message alert:** `submitContactMessageAction` (`lib/contact/actions.ts`) calls `notifyNewContactMessage` after a message is stored.
- **Instant site-change alerts:** every successful admin or MCP change sends a Telegram message through `notifyStoreChange` (`lib/telegram/activity.ts`) — product create/edit/delete, colour add/edit/delete, variant add/edit/stock updates, image add/edit/upload/delete, order status/payment/notes updates, store settings updates, contact-message status changes, two-factor authentication enable/disable and admin dashboard sign-ins (with a second Telegram message after a successful TOTP step). Each message shows what changed (old → new values), whether it was the admin dashboard or the MCP assistant, and the Damascus time.
- **Monthly restore reminder:** `.github/workflows/restore-reminder.yml` sends the restore-drill checklist on the 1st of each month (see *Backups & disaster recovery* above).
- **Unhandled error alerts:** server errors (`instrumentation.ts` → `onRequestError`) and browser errors (React error boundaries → `POST /api/errors/client`) send throttled, sanitised Telegram alerts (see *Error alerting* above).
- All alerts live in `lib/telegram/notifications.ts`, `lib/telegram/activity.ts` and `lib/observability/errors.ts`, use a short timeout and catch every error, so Telegram being down or unconfigured can never fail checkout, the contact form, the admin dashboard or MCP tools. Success/failure is logged in the Render logs (`[telegram] ...` / `[observability] ...`).

Typical new-product flow: `create_product` → `add_product_color` → `add_variant` (one per size) → `add_product_image`. Deleting a whole product stays in the admin dashboard on purpose.

### Client configuration

Claude Desktop (`claude_desktop_config.json`) / Cursor (`.cursor/mcp.json`) style remote HTTP server entry:

```json
{
  "mcpServers": {
    "stylek-store": {
      "type": "http",
      "url": "https://stylek-store.onrender.com/api/mcp",
      "headers": { "Authorization": "Bearer <MCP_API_KEY>" }
    }
  }
}
```

Clients that only accept a URL can use `https://stylek-store.onrender.com/api/mcp?key=<MCP_API_KEY>` instead (the key then appears in URLs/logs — prefer the header when possible).

### Operational notes

- **Cold start:** the free Render instance sleeps after 15 min idle; the first MCP request can take ~30–50 s. Clients with short timeouts may need a retry, or upgrade to the $7/mo Starter plan.
- **Rotating the key:** change `MCP_API_KEY` in Render → Environment and save (Render restarts the service). Generate one with `openssl rand -hex 32` or `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Update your MCP client config afterwards.
- **Local testing:** add `MCP_API_KEY=...` to `.env.local`, run `npm run dev` (or `npm run build && npm run start`), then POST JSON-RPC (`initialize`, `tools/list`, `tools/call`) with `Accept: application/json, text/event-stream` and the auth header.
- Write tools act on the live database immediately; treat the key like the admin password.

---

## Supabase setup runbook

Nothing in this repo contains secrets; keys never pass through any assistant or commit.

1. **Create the project** at [supabase.com](https://supabase.com) (choose the region closest to your customers).
2. **Run the migrations** in order — Supabase Dashboard → *SQL Editor* → new query → paste → Run:
   1. `supabase/migrations/0001_schema.sql` (enums, tables, indexes)
   2. `supabase/migrations/0002_functions.sql` (triggers, `is_admin()`, `place_order()`)
   3. `supabase/migrations/0003_rls.sql` (row level security)
   4. `supabase/migrations/0004_storage.sql` (storage buckets + policies)
   5. `supabase/migrations/0005_grants.sql` (API role table/sequence/function grants)
   - Then apply the later migrations in order: `0006_perf_indexes.sql`, `0007_sham_cash.sql`, `0008_studio_patterns.sql`, `0009_order_tracking.sql`, `0010_rate_limits.sql` (rate limiting), `0011_admin_audit_log.sql` (audit log) and `0012_analytics_events.sql` (cookieless funnel analytics).
3. **Seed development data** *(optional, dev only)*: run `supabase/seed.sql` — 2 customizable blanks + 3 ready-made products with colors and S–XXL variants/stock.
4. **Enable anonymous sign-ins**: *Authentication → Sign In / Providers* → enable **Anonymous sign-ins**. Guests then get a silent `auth.uid()` for the design studio and file uploads without creating an account.
5. **Create your admin user**: *Authentication → Users → Add user* (email + password, auto-confirm). Then in SQL Editor promote it:
   ```sql
   update public.profiles
   set role = 'admin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```
6. **Configure env vars**: Dashboard → *Project Settings → API*. Copy into `.env.local`:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` public or `publishable` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` or `secret` key → `SUPABASE_SERVICE_ROLE_KEY` (server-only — bypasses RLS, never expose to the browser)
7. **Regenerate types** (optional but recommended; the CLI replaces the hand-written `types/database.ts`):
   ```bash
   npx supabase login
   npx supabase gen types typescript --project-id <project-ref> --schema public > types/database.ts
   ```
8. **Verify**: set `NEXT_PUBLIC_WHATSAPP_NUMBER` (international digits, e.g. `9639xxxxxxxx`), `NEXT_PUBLIC_CONTACT_PHONE` and optionally `NEXT_PUBLIC_CONTACT_EMAIL` to show the floating WhatsApp button, footer links, and contact-page fallbacks. Values saved in **Admin → Store Settings** override these env fallbacks on the `/contact` page.

### Environment variables

| Variable | Scope | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Safe in browser; RLS protects all tables |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Used by admin actions/webhooks after verifying `is_admin()`; never prefix `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL` | public | Canonical URL for metadata/sitemap (defaults to `http://localhost:3000`) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | public | Digits only for `wa.me`; button hidden when empty; fallback for `/contact` when store settings have no WhatsApp number |
| `NEXT_PUBLIC_CONTACT_EMAIL` / `NEXT_PUBLIC_CONTACT_PHONE` | public | Footer/contact fallbacks when store settings leave them empty |
| `MCP_API_KEY` | **server only** | Shared secret for `/api/mcp` (`Authorization: Bearer <key>`, `x-api-key` or `?key=`); endpoint returns `503` when empty |
| `TELEGRAM_BOT_TOKEN` | **server only** | Telegram bot token from @BotFather for the MCP Telegram tools; never logged or returned |
| `TELEGRAM_CHAT_ID` | **server only** | Numeric chat id that receives Telegram reports/messages from the MCP tools |
| `REPORT_CRON_KEY` | **server only** | Shared secret for `POST /api/reports/telegram` (sent by the daily GitHub Actions workflow) |
| `RATE_LIMIT_SALT` | **server only** | Optional HMAC pepper for rate-limit identifiers (`rate_limits` never stores raw IPs/phones/emails); falls back to `SUPABASE_SERVICE_ROLE_KEY` when empty |

> **GitHub Actions-only secrets** (not Render env vars): `SUPABASE_DB_URL` (session pooler URI) and `BACKUP_ENCRYPTION_KEY` are used by the nightly backup workflow; `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL` and `REPORT_CRON_KEY` are reused there as GitHub repository secrets. See [Backups & disaster recovery](#backups--disaster-recovery).

---

## Architecture notes

### Money
- All amounts are **integer USD cents** in Postgres (`base_price`, `subtotal`, `total`, …).
- `store_settings.syp_exchange_rate` = SYP per 1 USD. SYP is display-only: `round(cents / 100 * rate)`.
- Helpers in `lib/format.ts`: `formatUSD`, `formatSYP`, `sypFromCents`, `normalizePhone`, `formatDateTime`.

### Ordering
- `place_order(p_payload jsonb)` (SECURITY DEFINER) validates the payload, locks variant rows, decrements stock, snapshots titles/colors/prices, computes shipping server-side, and writes `orders`, `order_items`, `order_item_files` atomically. Client-supplied prices are never trusted.
- Custom items must reference a design owned by the caller and a manifest of uploaded files: `preview` (from `design-previews`) and `original` (from `design-assets`, each registered in `design_assets` for that design).
- Storage buckets: `product-images` (public), `design-assets` (private originals), `design-previews` (private mockups), `print-files` (private; admin/print shop only). Upload paths always start with `{auth.uid()}/`.
- Admin server code verifies the session + `is_admin()` then uses `createAdminClient()` for privileged writes and short-lived signed URLs.
- Checkout calls `place_order` through a server action (`lib/checkout/actions.ts`); the browser never sends prices. `lib/checkout/errors.ts` maps RPC error codes (e.g. `insufficient_stock:<variant_id>`, `unsupported_payment_method`, `invalid_customer_phone`) to customer-facing Arabic messages, and `lib/checkout/validation.ts` is shared by the client form and the server action.
- Cart totals on the client (`lib/cart/totals.ts`) intentionally mirror the RPC shipping rule for display only; the order total always comes from `place_order`.
- The confirmation receipt lives in `sessionStorage` (`stylek:receipt:v1`), is validated defensively on read, expires after 24 hours, and is not proof of payment — the order row in Postgres is the source of truth.

### Caching caveat for local builds
- `getCatalog()` uses `"use cache"` with `cacheTag("catalog")`. Next persists these entries under `.next/cache`, so after changing seed/mock data or `store_settings` locally, delete `.next/cache` before rebuilding; at runtime the cache is invalidated automatically after a successful order and after every admin write (`revalidateTag(CATALOG_CACHE_TAG, "max")` + `revalidatePath`).

### RTL & styling
- Root layout: `<html lang="ar" dir="rtl">`, Cairo via `next/font/google`.
- Use logical Tailwind utilities only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`). Konva coordinates stay LTR internally so mockups are not mirrored; Konva text nodes explicitly set `direction="rtl"` so Arabic and mixed Arabic/Latin text follow the bidi algorithm on the live stage and in exported previews.
- Theme tokens live in `app/globals.css` (`--brand` emerald `#047857`, hover `#065f46`, black/white neutrals). Components consume semantic classes: `bg-background`, `text-foreground`, `bg-muted`, `text-muted-foreground`, `border-border`, `bg-brand`, `text-brand`, `bg-brand-soft`, `shadow-soft`.
- Use `buttonVariants()` from `components/ui/button.tsx` for `<button>` / `<Link>` styling and `Container` for page width.

### Next.js 16 specifics
- `middleware.ts` is replaced by **`proxy.ts`** at the repo root (`lib/supabase/proxy.ts` holds the session-refresh logic).
- `cookies()` is async (`await cookies()`).
- `cacheComponents` is enabled: dynamic APIs (`cookies`, `headers`, `searchParams`) must be read inside a component wrapped in `<Suspense>` (or inside a `"use cache"`/dynamic boundary) to avoid build errors.
- `getAdminUser()` calls `await io()` (`next/cache`) before touching Supabase Auth. `supabase-js` reads `Date.now()` internally, which Next flags as an unstable value in the static shell when `cookies()` resolves during runtime prerendering (Partial Prefetching); `io()` excludes the auth read from prerender output and resolves immediately for real requests and Server Actions.
- Storefront chrome (Header/Footer/WhatsApp FAB) lives in `app/(storefront)/layout.tsx`; the root `app/layout.tsx` only renders `<html>`/`<body>`, so `/admin` pages never include storefront chrome.
- Route types come from `next build`/`next dev`; `LayoutProps<"/">` is generated automatically.
- Product image uploads use a Server Action with `experimental.serverActions.bodySizeLimit: "6mb"` (set in `next.config.ts`); the file cap is 4 MB (`PRODUCT_IMAGE_UPLOAD.maxBytes`) to stay under Vercel Functions' 4.5 MB request-body limit. Studio artwork (up to 25 MB) uploads directly from the browser to Supabase Storage, so it is not affected by the Vercel limit.
- `/contact` is statically prerendered and reads settings inside `<Suspense>`; valid contact messages are written to `contact_messages` by the Server Action with the public client (insert-only RLS policy in `0003_rls.sql`).

---

## Folder structure

```text
pod-store/
├─ app/                          # All routes (Arabic RTL root layout)
│  ├─ layout.tsx                 # <html lang="ar" dir="rtl">, Cairo, font/theme only (no chrome)
│  ├─ icon.svg · globals.css · not-found.tsx
│  ├─ (storefront)/              # Storefront route group: Header/Footer/WhatsApp FAB layout + pages
│  │  ├─ layout.tsx              # Storefront chrome (Header, Footer, WhatsApp FAB, skip link)
│  │  ├─ page.tsx                # Home (single <h1>)
│  │  ├─ shop/page.tsx · product/[slug]/page.tsx      # catalog listing + product page
│  │  ├─ cart/page.tsx · checkout/page.tsx · checkout/success/page.tsx   # cart, COD checkout, confirmation
│  │  ├─ studio/page.tsx         # Custom design studio (live Konva mockup, upload, Arabic text, add to cart)
│  │  ├─ contact/page.tsx         # Real contact page (channels card + validated message form → contact_messages)
│  │  ├─ login/page.tsx          # Customer login placeholder (admin uses /admin/login)
│  │  └─ privacy/ · terms/       # legal drafts
│  ├─ api/mcp/route.ts            # Stateless Streamable HTTP MCP endpoint (Bearer/x-api-key/?key auth)
│  ├─ api/reports/telegram/route.ts  # Scheduled Telegram report trigger (Bearer REPORT_CRON_KEY)
│  └─ admin/                     # Admin dashboard (no storefront chrome, robots noindex)
│     ├─ layout.tsx              # Admin root layout + metadata
│     ├─ login/page.tsx          # Admin login (checks is_admin())
│     └─ (dashboard)/            # Protected admin shell (Suspense-guarded layout)
│        ├─ layout.tsx · error.tsx · not-found.tsx
│        ├─ page.tsx             # Overview KPIs, settings summary, latest orders, low stock
│        ├─ orders/page.tsx · orders/[id]/page.tsx    # COD orders list + detail/inspection/update
│        ├─ products/page.tsx · products/new/page.tsx · products/[id]/page.tsx  # catalog & inventory mgmt
│        ├─ audit/page.tsx       # Admin/MCP mutation audit trail (newest first, paginated)
│        └─ settings/page.tsx    # Store settings (rate, shipping, free threshold, WhatsApp, COD)
├─ components/
│  ├─ ui/                        # Container, buttonVariants
│  ├─ layout/                    # Header (client, mobile menu, cart badge), Footer
│  ├─ shared/                    # WhatsAppButton, ComingSoon
│  ├─ catalog/                   # ProductCard, ProductGrid, CatalogFilters, skeletons, empty/unavailable states
│  ├─ product/                   # ProductView, ProductGallery, ProductPurchase, ProductSkeleton
│  ├─ cart/                      # CartView, CartItemRow, TotalsBreakdown, ClearCartButton, EmptyCart, CartSkeleton
│  ├─ checkout/                  # CheckoutForm, OrderConfirmation
│  ├─ contact/                   # ContactForm (client, useActionState, inline errors, char counter, success reset)
│  ├─ studio/                    # StudioLoader (dynamic Workspace), StudioWorkspace, StudioCanvasHost (deferred Konva), StudioCanvas (react-konva), GarmentPicker, LayerList, LayerInspector
│  └─ admin/                     # AdminShell, AdminLoginForm, AdminAlert, AdminSkeletons, StatusBadge,
│                                # OrderUpdateForm, OrderDesignSnapshot, ProductForm, ColorForm, ImageForm,
│                                # VariantsTable, AddVariantForm, InlineActionForm, SettingsForm, …
├─ lib/
│  ├─ supabase/                  # client.ts (browser), server.ts, admin.ts (service role), proxy.ts, public.ts (cookie-less anon)
│  ├─ format.ts · utils.ts · constants.ts · seo.ts · color.ts · hooks/
│  ├─ catalog/                   # queries (cached), selectors, filters, types, constants, images
│  ├─ cart/                      # types, totals, constants, localStorage store
│  ├─ checkout/                  # validation, errors, service, actions, lines, receipt, types, providers/ (cod, registry)
│  ├─ orders/                    # labels.ts (status/payment enums + Arabic labels, shared with admin)
│  ├─ studio/                    # types, constants, canvas (layer helpers, Zod-free), schema (Zod snapshot validation), garment (printable areas), quality (DPI), preview (offscreen render), fonts, selectors, format, service (lazy uploads + DB + cart manifest)
│  ├─ contact/                   # types, Zod validation, submitContactMessageAction (inserts contact_messages)
│  ├─ mcp/                       # auth (constant-time key check), server (McpServer tools), store (service-role reads/writes), helpers
│  ├─ telegram/                  # client (Bot API sendMessage/getMe), report (site health + orders/stock/messages report formatting), notifications (instant order/message alerts), auth (report key)
│  ├─ security/                  # rate-limit.ts (HMAC-keyed DB fixed-window limiter + per-action rules/messages)
│  └─ admin/                     # auth (getAdminUser/requireAdminPage), auth-actions, queries (orders/products/settings + signed URLs), audit (best-effort writer), audit-queries, product-actions, order-actions, settings-actions, validation, format, types, styles
├─ types/
│  ├─ database.ts                # public schema types (hand-written now, CLI-generated later)
├─ supabase/
│  ├─ migrations/0001_schema.sql … 0011_admin_audit_log.sql
│  └─ seed.sql
├─ proxy.ts                      # Next 16 session refresh entry point
├─ next.config.ts · tsconfig.json · eslint.config.mjs · package.json
└─ .env.example
```

---

## Design decisions locked in

| Decision | Choice |
| --- | --- |
| Language | Arabic only, RTL (no i18n framework; additive English migration later if needed) |
| Brand | **ستايلك** |
| Theme | Minimal black/white + emerald accent (`#047857`), Cairo font |
| Currency | USD (stored as cents) + approximate SYP display via `store_settings.syp_exchange_rate` |
| Studio access | Guest via Supabase anonymous auth (`signInAnonymously()`, upgradeable to a real account later); anonymous sign-ins must be enabled in the dashboard |
| Payments | Cash on Delivery via `place_order`; `payment_transactions` + provider folder reserved for future gateways (Stripe/local) |
| Catalog data | Data-driven in Supabase; images in `product-images` bucket |
| Print quality | 300 DPI target for printable area; non-blocking warning below 150 DPI (previews are 300×360 JPEG; originals are kept untouched) |
