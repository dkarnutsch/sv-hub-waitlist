#!/usr/bin/env bash
# Creates the D1 database on the first run (EU jurisdiction), migrates it and deploys the Worker.
# Requires CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID (or `wrangler login` locally).
set -euo pipefail
DB=svhub-waitlist
find_id() { npx wrangler d1 list --json | jq -r --arg n "$DB" '.[] | select(.name == $n) | .uuid'; }
ID=$(find_id)
if [ -z "$ID" ]; then
  npx wrangler d1 create "$DB" --jurisdiction eu
  ID=$(find_id)
fi
sed -i "s/00000000-0000-0000-0000-000000000000/$ID/" wrangler.jsonc
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
# Optional: Slack-Benachrichtigung bei neuen Anmeldungen (Incoming-Webhook-URL als Worker-Secret)
if [ -n "${SLACK_WEBHOOK_URL:-}" ]; then
  printf '%s' "$SLACK_WEBHOOK_URL" | npx wrangler secret put SLACK_WEBHOOK_URL
fi
