export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/waitlist" || request.method !== "POST") {
      return env.ASSETS.fetch(request);
    }
    const form = await request.formData();
    const email = String(form.get("email") || "").trim().toLowerCase();
    // Honeypot: Bots füllen das versteckte Feld aus
    if (!form.get("website") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254) {
      await env.DB.prepare("INSERT OR IGNORE INTO waitlist (email) VALUES (?)").bind(email).run();
    }
    return Response.redirect(new URL("/danke", url), 303);
  },
};
