# Profile Avatars on Cloudflare R2 (`docs/AVATARS_R2.md`)

> **Status:** Deferred (documentation only). Currently profile photos remain in Cloudflare D1 (`user_avatars`) with Cloudflare Edge Cache (`Cache-Control: immutable` on `?v=<etag>` URLs). Do **not** bind or assume R2 is enabled until the operator provisions an R2 bucket.

---

## Why Move Avatars Out of D1 Later

Live inspection of the production `accounts` D1 database (`392aacf8-1b43-490a-9519-ced4daf5a40f`) showed:
- `6` uploaded avatars consume **`100,327` bytes** (~`16.7 KB` average) inside `user_avatars.data` (`BLOB`).
- At `25,000` users with a `50%` upload rate, binary blobs in SQLite would add **~`209 MB`** inside D1 alone and bloat SQLite backups/dumps.
- [`cloudflare-worker/src/routes/public-internal.ts`](../cloudflare-worker/src/routes/public-internal.ts) **already checks `env.AVATARS_BUCKET` first** (`avatars/${userId}`) and falls back to D1 `user_avatars`, so migration is zero-downtime once R2 is enabled.

---

## Step-by-Step R2 Migration Runbook (When Ready)

1. **Create the R2 bucket in Cloudflare Dashboard (or Wrangler):**
   - Bucket name: `bansify-avatars`
   - Location hint: automatic or APAC (nearest primary traffic).

2. **Bind the bucket in `cloudflare-worker/wrangler.toml`:**
   ```toml
   [[r2_buckets]]
   binding = "AVATARS_BUCKET"
   bucket_name = "bansify-avatars"
   ```

3. **Backfill existing D1 blobs into R2 before dropping `user_avatars`:**
   - Ensure the avatar upload handler writes new uploads strictly to `env.AVATARS_BUCKET.put('avatars/' + userId, bytes, { httpMetadata: { contentType } })` (skip writing `user_avatars` rows).
   - Export/copy each row from `user_avatars` (`user_id`, `mime_type`, `data`) into `avatars/<user_id>` in `bansify-avatars`.
   - Verify `GET https://api.bansify.com/avatars/<user_id>` returns `200 OK` from R2 with `ETag` and `Content-Type`.

4. **Drop the legacy D1 blob table and compact:**
   - Remove the D1 fallback branch from [`routes/public-internal.ts`](../cloudflare-worker/src/routes/public-internal.ts) and [`routes/auth-profile.ts`](../cloudflare-worker/src/routes/auth-profile.ts).
   - Run a follow-up D1 migration:
     ```sql
     DROP TABLE IF EXISTS user_avatars;
     ```
