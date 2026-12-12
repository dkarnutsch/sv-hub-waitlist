const FROM = { email: "warteliste@mail.svhub.at", name: "svhub" };
const REPLY_TO = "kontakt@svhub.at";
const TOKEN_TTL = "-7 days"; // Bestätigungslink gilt 7 Tage, danach wird der Eintrag gelöscht
const RESEND_AFTER = "-10 minutes"; // Mails an dieselbe Adresse höchstens alle 10 Minuten

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/waitlist" && request.method === "POST") return signup(request, env, url);
    if (url.pathname === "/api/confirm" && request.method === "GET") return confirmPage(url);
    if (url.pathname === "/api/confirm" && request.method === "POST") return confirm(request, env, url, ctx);
    if (url.pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    return env.ASSETS.fetch(request);
  },
};

async function signup(request, env, url) {
  const form = await request.formData();
  const email = String(form.get("email") || "").trim().toLowerCase();
  // Honeypot: Bots füllen das versteckte Feld aus
  if (form.get("website") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return redirect(url, "/danke");
  }

  // Abgelaufene, nie bestätigte Anmeldungen löschen
  await env.DB.prepare(
    "DELETE FROM waitlist WHERE confirmed_at IS NULL AND token_sent_at < datetime('now', ?)"
  ).bind(TOKEN_TTL).run();

  const token = randomToken();
  // Neu anlegen, oder bei unbestätigter Adresse einen neuen Link ausstellen (mit Sperrfrist).
  // Bereits bestätigte Adressen bleiben unverändert und bekommen keine Mail.
  const row = await env.DB.prepare(
    `INSERT INTO waitlist (email, token_hash, token_sent_at) VALUES (?1, ?2, datetime('now'))
     ON CONFLICT (email) DO UPDATE SET token_hash = ?2, token_sent_at = datetime('now')
       WHERE confirmed_at IS NULL
         AND (token_sent_at IS NULL OR token_sent_at < datetime('now', ?3))
     RETURNING email`
  ).bind(email, await sha256(token), RESEND_AFTER).first();

  if (row) {
    const link = new URL(`/api/confirm?token=${token}`, url).href;
    try {
      await env.EMAIL.send({
        from: FROM,
        to: email,
        replyTo: REPLY_TO,
        subject: "Bitte bestätigen Sie Ihre Anmeldung zur svhub-Warteliste",
        text: mailText(link),
        html: mailHtml(link),
      });
    } catch (err) {
      console.error("Bestätigungsmail fehlgeschlagen", err);
      await env.DB.prepare("DELETE FROM waitlist WHERE email = ? AND confirmed_at IS NULL").bind(email).run();
      return redirect(url, "/fehler");
    }
  }
  // Immer dieselbe Antwort, damit nicht abfragbar ist, wer schon eingetragen ist
  return redirect(url, "/danke");
}

// GET zeigt nur eine Schaltfläche: Link-Scanner in Mailprogrammen rufen Links automatisch auf
// und dürfen die Anmeldung nicht bestätigen.
function confirmPage(url) {
  const token = url.searchParams.get("token") || "";
  if (!/^[0-9a-f]{64}$/.test(token)) return redirect(url, "/link-ungueltig");
  return new Response(
    page(
      "Anmeldung bestätigen",
      `<h1>Fast geschafft</h1>
<p>Bitte bestätigen Sie, dass Sie auf die Warteliste von svhub möchten.</p>
<form method="post" action="/api/confirm"><input type="hidden" name="token" value="${token}">
<button type="submit" style="margin-top:16px;min-height:52px;padding:0 24px;border:0;border-radius:12px;background:#14161A;color:#F6F3EC;font:inherit;font-size:16px;font-weight:600;cursor:pointer">Anmeldung bestätigen</button></form>`
    ),
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" } }
  );
}

async function confirm(request, env, url, ctx) {
  const form = await request.formData();
  const token = String(form.get("token") || "");
  if (!/^[0-9a-f]{64}$/.test(token)) return redirect(url, "/link-ungueltig");
  const row = await env.DB.prepare(
    `UPDATE waitlist SET confirmed_at = datetime('now'), token_hash = NULL
     WHERE token_hash = ? AND confirmed_at IS NULL AND token_sent_at >= datetime('now', ?)
     RETURNING email`
  ).bind(await sha256(token), TOKEN_TTL).first();
  // Slack-Benachrichtigung erst, wenn die Anmeldung bestätigt ist (blockiert die Weiterleitung nicht)
  if (row && env.SLACK_WEBHOOK_URL) ctx.waitUntil(notifySlack(env, row.email));
  return redirect(url, row ? "/bestaetigt" : "/link-ungueltig");
}

async function notifySlack(env, email) {
  try {
    // Slack-Steuerzeichen maskieren, damit die Adresse nicht als Link/Mention interpretiert wird
    const safe = email.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM waitlist WHERE confirmed_at IS NOT NULL").first();
    const res = await fetch(env.SLACK_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `Neue Anmeldung auf der svhub-Warteliste: ${safe} (insgesamt ${count.n} bestätigt)` }),
    });
    if (!res.ok) console.error("Slack webhook failed", res.status, await res.text());
  } catch (err) {
    console.error("Slack webhook error", err);
  }
}

function redirect(url, path) {
  return Response.redirect(new URL(path, url), 303);
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(text) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function mailText(link) {
  return `Guten Tag,

Sie (oder jemand mit Ihrer E-Mail-Adresse) haben sich auf svhub.at für die Warteliste eingetragen.
Bitte bestätigen Sie Ihre Anmeldung über diesen Link:

${link}

Der Link ist 7 Tage gültig. Wenn Sie sich nicht angemeldet haben, ignorieren Sie diese E-Mail einfach – Ihre Adresse wird dann automatisch gelöscht.

svhub – die Software für Sachverständige
https://svhub.at · Impressum: https://svhub.at/impressum`;
}

function mailHtml(link) {
  return `<!doctype html><html lang="de"><body style="margin:0;padding:32px 16px;background:#F6F3EC;font-family:Inter,Arial,sans-serif;color:#14161A;line-height:1.6">
<div style="max-width:520px;margin:0 auto">
<p style="font-family:Georgia,serif;font-size:28px;margin:0 0 24px">svhub<span style="color:#FF5B1F">.</span></p>
<p>Guten Tag,</p>
<p>Sie (oder jemand mit Ihrer E-Mail-Adresse) haben sich auf svhub.at für die Warteliste eingetragen. Bitte bestätigen Sie Ihre Anmeldung:</p>
<p style="margin:28px 0"><a href="${link}" style="display:inline-block;padding:14px 24px;border-radius:12px;background:#14161A;color:#F6F3EC;text-decoration:none;font-weight:600">Anmeldung bestätigen</a></p>
<p style="font-size:14px;color:#5B6170">Der Link ist 7 Tage gültig. Wenn Sie sich nicht angemeldet haben, ignorieren Sie diese E-Mail einfach – Ihre Adresse wird dann automatisch gelöscht.</p>
<p style="font-size:13px;color:#5B6170;margin-top:32px">svhub – die Software für Sachverständige · <a href="https://svhub.at/impressum" style="color:#5B6170">Impressum</a> · <a href="https://svhub.at/datenschutz" style="color:#5B6170">Datenschutz</a></p>
</div></body></html>`;
}

function page(title, body) {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} – svhub</title>
<meta name="robots" content="noindex">
<link rel="stylesheet" href="/style.css">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Ccircle cx='8' cy='8' r='7' fill='%23FF5B1F'/%3E%3C/svg%3E">
</head>
<body>
<main class="legal"><a class="logo" href="/">svhub<i></i></a>
${body}
</main>
</body>
</html>`;
}
