# Domain names

**Do not change anything without approval.** `bruzdigital.com` is managed at Cloudflare. Looked up on 2026-12-12: `client.bruzdigital.com` does not exist yet, so adding it disturbs nothing.

## Before touching anything

In Cloudflare: **DNS → Records → Import and Export → Export**, and keep the file. That is the undo.

## 1. The portal

Add the domain in Netlify first, then in Cloudflare add what Netlify shows, which will look like:

| Type | Name | Content | Proxy |
|---|---|---|---|
| CNAME | `client` | `<our-site>.netlify.app` | **DNS only** (grey cloud) |

Grey matters: with the orange cloud, Netlify may fail to issue the security certificate. Adding the domain in Netlify before the record stops anyone else claiming it.

Check: <https://client.bruzdigital.com> opens the sign-in page with a padlock.

## 2. Email, only when email is approved

Use a separate name, `notices.bruzdigital.com`, so that the portal can never harm the company's ordinary email. Add it in Resend and copy exactly what it shows: normally an MX and a TXT record on `send.notices`, and a TXT record on `resend._domainkey.notices`.

**Never edit the existing MX records or the `v=spf1` record on `bruzdigital.com`.** Turn Resend's click and open tracking off, because it rewrites the links in password-reset emails.

## Undo

Delete the records added above. Nothing else depends on them.

## Seen while looking: worth asking about

Neither is part of the portal, and neither has been changed.

- `bruzdigital.com` delivers mail to **Google** and lists **Hostinger** as a fallback. If Hostinger is no longer used, some messages could go missing there.
- There is no DMARC record, so others can more easily pretend to write from `bruzdigital.com`.
