# svhub.at

Statische Landingpage + Warteliste, komplett auf Cloudflare (Worker mit Static Assets + D1).

## Einmalig einrichten

```bash
npx wrangler login
npx wrangler d1 create svhub-waitlist        # database_id in wrangler.jsonc eintragen
npx wrangler d1 execute svhub-waitlist --remote --file=schema.sql
npx wrangler deploy
```

Vorher in `public/impressum.html` und `public/datenschutz.html` `[STRASSE NR]` und `[E-MAIL]` ersetzen.
Die Domain svhub.at muss als Zone im selben Cloudflare-Account liegen (bestehende DNS-Einträge für svhub.at / www entfernen).

## Warteliste ansehen / exportieren

```bash
npx wrangler d1 execute svhub-waitlist --remote --command "SELECT * FROM waitlist ORDER BY created_at"
```

Lokal testen: `npx wrangler d1 execute svhub-waitlist --local --file=schema.sql && npx wrangler dev`
