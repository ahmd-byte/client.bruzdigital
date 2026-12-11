# Release checklist

## Before launch

**Decided by the founder**
- [ ] Repository made private (D1)
- [ ] Hosting and database region chosen ([hosting](hosting.md))
- [ ] DeepSeek: yes or no to data in China (D3). Until then AI stays off
- [ ] Email: whether to switch it on, and whether clients get one when approval is needed (D5)
- [ ] Two super admins named, a person for backups, and a person to call in an incident
- [ ] Team names and logo supplied
- [ ] Launch approved, in writing

**Legal, with a lawyer**
- [ ] Privacy notice for clients
- [ ] Malaysia's PDPA: data leaving Malaysia, breach duties, whether a data protection officer is needed
- [ ] How long information is kept ([SECURITY §6](../../SECURITY.md))

**Technical**
- [ ] `npm run check`, `npm run db:test` and `npm run test:e2e` pass on the exact commit
- [ ] `npm audit` finds nothing
- [ ] `npm run preflight -- .env.launch` passes
- [ ] A backup has been restored into a spare hosted project
- [ ] Two-step sign-in is on for the Netlify, Supabase, Cloudflare, GitHub and Resend accounts

## After launch, before inviting a client

With two made-up clients:

- [ ] The address shows a padlock, and `http://` becomes `https://`
- [ ] `/dev` shows *not found*
- [ ] There is no way to register, and a made-up password is refused
- [ ] Staff cannot get in without an authenticator code
- [ ] Client A cannot open Client B's project, approval or file, by pasting the address
- [ ] The database refuses Client A when called directly, without the portal
- [ ] A file of just under 4 MB can be uploaded, downloaded and approved; then approval appears for staff
- [ ] The job runner answers 200, and refuses a wrong secret
- [ ] Repeated wrong passwords are refused, **including with a made-up `x-forwarded-for` header**. If that gets round it, do not launch: the portal must read the host's own visitor address instead
- [ ] On a phone on mobile data, the client's first page shows within 2.5 seconds
- [ ] With a screen reader, a client can find and answer an approval
- [ ] It works in Chrome, and in Safari on an iPhone
- [ ] If email is on: a password reset arrives, and not in spam
- [ ] Going back to the previous release works
- [ ] The made-up clients are archived, and the first backup is made

## Every week

- [ ] Backup made
- [ ] Nothing has failed under **Integrations**
- [ ] Netlify credits and Supabase size are comfortable

## Every three months

- [ ] A backup is restored, as practice
- [ ] Updates are installed, and everything retested
- [ ] People who have left are suspended
