# Mailey keepalive Worker

Pings `https://mailey.orkestr.run/` every 5 minutes so the Orkestr Starter
backend never hits its 30-minute idle sleep or relies on a manual wake.

Using the `mailey.orkestr.run` hostname (not the custom domain) ensures a
sleeping app is actually woken by the request; the custom domain can return
an Orkestr 404 while asleep.

## Deploy with Wrangler

```bash
cd keepalive
npx wrangler login
npx wrangler deploy
```

## Deploy from the Cloudflare dashboard

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Create Worker**.
2. Paste the contents of `worker.js` into the editor and deploy.
3. Open the worker → **Settings** → **Triggers** → **Cron triggers** → **Add**.
4. Enter `*/5 * * * *` and save.

## Verify

- Cron triggers section shows `*/5 * * * *` and no failures or `keepalive failed` logs.
- Fetching the worker URL manually pings the backend and returns
  `{"ok":true,"status":200,...}`.
