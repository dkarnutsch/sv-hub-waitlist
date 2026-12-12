# svhub.at

Statische Landingpage + Warteliste, komplett auf Cloudflare (Worker mit Static Assets + D1 in der EU).

## Deployment

Jeder Push auf `main` deployt per GitHub Actions (`.github/workflows/deploy.yml`) auf svhub.at.
Beim ersten Deploy legt `scripts/deploy.sh` die D1-Datenbank `svhub-waitlist` (EU) an und spielt `migrations/` ein.

Einmalig im Repo unter Settings › Secrets and variables › Actions:
- Secret `CLOUDFLARE_API_TOKEN` (Rechte: Workers Scripts, D1, Workers Routes, Zone DNS – jeweils Edit)
- Variable `CLOUDFLARE_ACCOUNT_ID`
- Optional: Secret `SLACK_WEBHOOK_URL` – Slack Incoming Webhook (api.slack.com/apps › Incoming Webhooks › Channel wählen). Bei jeder bestätigten Anmeldung (Klick auf den Link in der Bestätigungsmail) kommt dann eine Nachricht mit der E-Mail-Adresse in den Channel. Ohne das Secret wird nichts gesendet.

Einmalig für die Bestätigungsmails (Double-Opt-In) Email Sending für die Subdomain `mail.svhub.at` aktivieren (legt dort SPF/DKIM-Einträge an), im Dashboard unter Email Service oder mit:

```bash
npx wrangler email sending enable mail.svhub.at
```

Versendet wird von `warteliste@mail.svhub.at`, Antworten gehen an `kontakt@svhub.at`. Die MX/SPF-Einträge der Apex-Domain `svhub.at` (Postfächer bei IONOS) bleiben unberührt.

Die Zone svhub.at muss im selben Cloudflare-Account liegen; bestehende DNS-Einträge für `svhub.at` / `www` vorher entfernen.

## Lokal

```bash
npm install
npm run dev
```

## Warteliste ansehen / exportieren

Anmeldungen zählen erst nach Klick auf den Bestätigungslink (Double-Opt-In). Nur bestätigte Adressen anschreiben:

```bash
npx wrangler d1 execute svhub-waitlist --remote --command "SELECT email, created_at, confirmed_at FROM waitlist WHERE confirmed_at IS NOT NULL ORDER BY created_at"
```

Unbestätigte Einträge werden nach 7 Tagen automatisch gelöscht (bei der nächsten Anmeldung).
