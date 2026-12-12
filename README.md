# svhub.at

Statische Landingpage + Warteliste, komplett auf Cloudflare (Worker mit Static Assets + D1 in der EU).

## Deployment

Jeder Push auf `main` deployt per GitHub Actions (`.github/workflows/deploy.yml`) auf svhub.at.
Beim ersten Deploy legt `scripts/deploy.sh` die D1-Datenbank `svhub-waitlist` (EU) an und spielt `migrations/` ein.

Einmalig im Repo unter Settings › Secrets and variables › Actions:
- Secret `CLOUDFLARE_API_TOKEN` (Rechte: Workers Scripts, D1, Workers Routes, Zone DNS – jeweils Edit)
- Variable `CLOUDFLARE_ACCOUNT_ID`
- Optional: Secret `SLACK_WEBHOOK_URL` – Slack Incoming Webhook (api.slack.com/apps › Incoming Webhooks › Channel wählen). Bei jeder neuen Anmeldung kommt dann eine Nachricht mit der E-Mail-Adresse in den Channel. Ohne das Secret wird nichts gesendet.

Die Zone svhub.at muss im selben Cloudflare-Account liegen; bestehende DNS-Einträge für `svhub.at` / `www` vorher entfernen.

## Lokal

```bash
npm install
npm run dev
```

## Warteliste ansehen / exportieren

```bash
npx wrangler d1 execute svhub-waitlist --remote --command "SELECT * FROM waitlist ORDER BY created_at"
```
