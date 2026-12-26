// Use Orkestr's default hostname: custom domains can return a 404 gateway
// page while the app is asleep instead of triggering wake-up, and /healthz
// is treated as a health probe rather than real app traffic.
const KEEPALIVE_URL = 'https://mailey.orkestr.run/'

async function ping(attempt = 1) {
  try {
    const res = await fetch(KEEPALIVE_URL, {
      headers: {
        'user-agent': 'mailey-keepalive-worker/1.1',
        accept: 'text/html,application/json',
      },
      cf: { cacheTtl: 0 },
    })
    const body = await res.text()

    // 503 is Orkestr's "Waking up your app..." page. Wait for the cold start
    // and follow up once so the wake completes cleanly.
    if (res.status === 503 && attempt === 1) {
      console.log('keepalive: app was asleep (503), waiting for wake-up')
      await new Promise((resolve) => setTimeout(resolve, 15000))
      return ping(2)
    }

    if (!res.ok) {
      console.error(
        `keepalive failed: HTTP ${res.status} ${body.slice(0, 200)}`,
      )
      return { ok: false, status: res.status, url: KEEPALIVE_URL }
    }

    console.log(`keepalive ok: HTTP ${res.status} (${body.length} bytes)`)
    return {
      ok: true,
      status: res.status,
      url: KEEPALIVE_URL,
      bytes: body.length,
    }
  } catch (err) {
    console.error(`keepalive fetch failed: ${String(err)}`)
    return { ok: false, error: String(err), url: KEEPALIVE_URL }
  }
}

export default {
  async scheduled(_controller, _env, ctx) {
    ctx.waitUntil(ping())
  },
  async fetch() {
    const result = await ping()
    return Response.json(result, { status: result.ok ? 200 : 502 })
  },
}
