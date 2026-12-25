package routes

import (
	"encoding/base64"
	"html/template"
	"net/http"
	"strings"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/app"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/mailer"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
)

var welcomeTemplate = template.Must(template.New("welcome").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="dark" />
  <title>Mailey API</title>
  <style>
    :root {
      color-scheme: dark;
      font-family: 'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background:
        radial-gradient(70% 60% at 85% 0%, rgb(56 189 248 / 0.16), transparent 60%),
        radial-gradient(60% 55% at 0% 100%, rgb(129 140 248 / 0.14), transparent 65%),
        #0f172a;
      color: #f8fafc;
    }
    .card {
      width: 100%;
      max-width: 620px;
      padding: 36px 32px 30px;
      border: 1px solid #263043;
      border-radius: 18px;
      background: #0b1220;
      box-shadow: 0 30px 80px -40px rgb(2 6 23 / 0.9);
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { width: 44px; height: 44px; border-radius: 10px; }
    .brand-name { font-size: 13px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; color: #94a3b8; }
    h1 { margin: 18px 0 0; font-size: clamp(1.9rem, 5vw, 2.5rem); line-height: 1.1; letter-spacing: -0.03em; }
    .lede { margin: 10px 0 0; max-width: 44ch; font-size: 15px; line-height: 1.65; color: #94a3b8; }
    .status {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-top: 18px;
      padding: 5px 11px;
      border: 1px solid rgb(56 189 248 / 0.3);
      border-radius: 999px;
      background: rgb(56 189 248 / 0.1);
      color: #7dd3fc;
      font-size: 12px;
      font-weight: 600;
    }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: #38bdf8; box-shadow: 0 0 0 4px rgb(56 189 248 / 0.14); }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 24px; }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 10px 16px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 700;
      text-decoration: none;
      transition: background-color 0.15s ease;
    }
    .btn-primary { background: #4f46e5; color: #ffffff; }
    .btn-primary:hover { background: #4338ca; }
    .btn-secondary { border: 1px solid #334155; color: #e2e8f0; }
    .btn-secondary:hover { border-color: #64748b; background: #111a2c; color: #ffffff; }
    .endpoints {
      margin: 26px 0 0;
      border-top: 1px solid #1c2638;
      padding-top: 18px;
      display: grid;
      gap: 10px;
    }
    .endpoint { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; }
    .method { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; font-weight: 700; color: #7dd3fc; }
    .endpoint code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: #e2e8f0; }
    .endpoint span.desc { color: #64748b; font-size: 12px; }
    footer { margin-top: 24px; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <main class="card">
    <div class="brand">
      <img src="data:image/png;base64,{{.Logo}}" alt="Mailey" />
      <span class="brand-name">Mailey</span>
    </div>
    <h1>Mailey API</h1>
    <p class="lede">The endpoint is live and accepting form submissions. Send a POST to <code>/submit</code> with your public form access key.</p>
    <div class="status"><span class="dot"></span> API online</div>
    <div class="actions">
      {{if .AppURL}}<a class="btn btn-primary" href="{{.AppURL}}">Open Dashboard</a>{{end}}
      {{if .DocsURL}}<a class="btn btn-secondary" href="{{.DocsURL}}">Read the Docs</a>{{end}}
    </div>
    <div class="endpoints">
      <div class="endpoint">
        <div><span class="method">POST</span> <code>/submit</code></div>
        <span class="desc">Public form submission endpoint</span>
      </div>
      <div class="endpoint">
        <div><span class="method">POST</span> <code>/mcp</code></div>
        <span class="desc">Streamable-HTTP MCP server</span>
      </div>
      <div class="endpoint">
        <div><span class="method">GET</span> <code>/healthz</code></div>
        <span class="desc">Health check</span>
      </div>
    </div>
    <footer>Delivered by Mailey · mailey-mail.co.ke</footer>
  </main>
</body>
</html>`))

func welcomeHandler(a *app.Application) http.HandlerFunc {
	logo := base64.StdEncoding.EncodeToString(mailer.LogoInlineImage().Content)
	appURL := strings.TrimRight(a.Config.AppURL, "/")
	docsURL := ""
	if appURL != "" {
		docsURL = appURL + "/docs"
	}

	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Vary", "Accept")
		w.Header().Set("X-Content-Type-Options", "nosniff")

		if strings.Contains(r.Header.Get("Accept"), "text/html") {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusOK)
			_ = welcomeTemplate.Execute(w, struct {
				Logo    string
				AppURL  string
				DocsURL string
			}{
				Logo:    logo,
				AppURL:  appURL,
				DocsURL: docsURL,
			})
			return
		}

		_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
			"name":   "Mailey API",
			"status": "ok",
		})
	}
}
