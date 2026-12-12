export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/waitlist" || request.method !== "POST") {
      return env.ASSETS.fetch(request);
    }
    const form = await request.formData();
    const email = String(form.get("email") || "").trim().toLowerCase();
    // Honeypot: Bots füllen das versteckte Feld aus
    if (!form.get("website") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254) {
      const result = await env.DB.prepare("INSERT OR IGNORE INTO waitlist (email) VALUES (?)").bind(email).run();
      // Nur bei echten Neuanmeldungen benachrichtigen, nicht bei Duplikaten
      if (result.meta.changes > 0 && env.SLACK_WEBHOOK_URL) {
        ctx.waitUntil(notifySlack(env, email));
      }
    }
    return Response.redirect(new URL("/danke", url), 303);
  },
};

async function notifySlack(env, email) {
  try {
    // Slack-Steuerzeichen maskieren, damit die Adresse nicht als Link/Mention interpretiert wird
    const safe = email.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM waitlist").first();
    const res = await fetch(env.SLACK_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `Neue Anmeldung auf der svhub-Warteliste: ${safe} (insgesamt ${row.n})`,
      }),
    });
    if (!res.ok) console.error("Slack webhook failed", res.status, await res.text());
  } catch (err) {
    console.error("Slack webhook error", err);
  }
}
