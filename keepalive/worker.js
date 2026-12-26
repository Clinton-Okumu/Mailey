const HEALTH_URL = 'https://api.mailey-mail.co.ke/healthz'

async function ping() {
  try {
    const res = await fetch(HEALTH_URL, {
      headers: { 'user-agent': 'mailey-keepalive-worker/1.0' },
    })
    const body = await res.text()
    if (!res.ok) {
      console.error(`keepalive failed: HTTP ${res.status} ${body.slice(0, 200)}`)
      return { ok: false, status: res.status }
    }
    return { ok: true, status: res.status, body: body.slice(0, 200) }
  } catch (err) {
    console.error(`keepalive fetch failed: ${String(err)}`)
    return { ok: false, error: String(err) }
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
