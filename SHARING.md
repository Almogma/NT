# Sharing the site for a limited time

`share/` is a Cloudflare Worker that shows the site only to people who hold a link. Each link ends on its own date, usually a week after it was made. It reads the public site as it is now, so there is no second copy to update.

**What it does not do:** the public site on GitHub Pages stays open to anyone who knows its address, and the site itself links to this repository. Closing it fully means making the repository private.

## How a link works

- The link is `https://<worker address>/s/<token>`, where the token is random and long.
- The KV namespace `LINKS` holds one entry for each link. The key is the SHA-256 of the token, and the value is `{"label": "...", "expires": "2026-12-31T12:00:00Z"}`. Only the person who made the link knows the token.
- An open page closes itself when the link ends. The offline copy that the public site keeps is switched off here, because it would outlive the link.
- To end a link early, delete its entry in the Cloudflare dashboard under **Storage & databases, Workers KV**. Cloudflare can take a minute or more to apply it everywhere.
- Anyone who receives the link can pass it on. Give each person a link of their own if you may want to end one and not the others.

## Making a link

```sh
token=$(openssl rand -hex 16)
key=$(printf %s "$token" | sha256sum | cut -d' ' -f1)
expires=$(date -u -d '+7 days' +%FT%TZ)
npx wrangler kv key put "$key" "{\"label\":\"who it is for\",\"expires\":\"$expires\"}" --binding LINKS --remote -c share/wrangler.jsonc
echo "/s/$token"
```

Never commit a token or paste one into an issue.

## Checks

`node share/check.mjs` tests the gate without Cloudflare. It also runs in CI.

Cloudflare's free plan allows [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits/). Past that it shows an error until midnight UTC, and nothing is charged.
