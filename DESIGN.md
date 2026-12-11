# Design

Status: in use. Tokens live in `src/app/globals.css`; previews are at `/dev/design`, `/dev/client` and `/dev/admin` (development and test only).

## 1. Principles

1. **Answer first.** The client overview opens with sentences, not metrics: done, now, next, needed from you.
2. **One action.** If the client owes something, it is the most prominent element. If not, the page says so.
3. **Plain words.** "Testing", not "QA sprint". "Waiting for you", not "Awaiting client".
4. **Type and alignment before boxes.** A border or card must group something.
5. **Honest states.** No invented numbers; unknown is shown as unknown.

Client: calm and roomy (Linear + Apple as references). Admin: dense and quick (Linear + Vercel). Same tokens, two densities. Copy neither.

**Signature element: the milestone rail.** One continuous line of done, now and next that appears at every scale: strip on the overview, full timeline on a project, compact cell in admin tables.

## 2. Colour

Measured WCAG contrast. The brand accents **fail as text on light backgrounds** and white text fails on them, so each has a darker text variant.

| Token | Value | Contrast | Use |
|---|---|---|---|
| brand | #163B8C | 10.30 on white, 9.57 on frost | Primary buttons, links |
| ink | #10243A | 14.61 on frost | Text |
| frost | #F3F7FB | – | Page background |
| turquoise | #16B8C4 | 2.42 on white | Fill only: progress line, current marker, with ink (6.51) |
| turquoise-text | #0B6F78 | 5.90 white, 5.48 frost | Accent text |
| orange | #F49A38 | 2.20 on white | Fill only: "needs you" marker, with ink (7.13) |
| orange-text | #8F4B00 | 6.62 white, 6.15 frost | Warning text |
| muted | #52657A | 6.00 white, 5.57 frost | Secondary text |
| control-border | #7A8CA0 | 3.45 white, 3.21 frost | Input borders |
| success / danger | #1B6E45 / #B3261E | 5.80 / 6.07 on frost | Always with a word or icon |

Turquoise and orange fills are below the 3:1 non-text minimum on white, so they never carry meaning alone. Orange is reserved for "needs you". Light theme only in MVP.

## 3. Type, space, shape

- Candidate typeface: Hanken Grotesk (open licence), self-hosted through `next/font`, tabular figures. Compare with one alternative at Stage 1.
- Sizes: 12, 14, 16, 20, 24, 30. Client body 16, admin body 14. No heading over 30.
- Space: 4 px base: 4, 8, 12, 16, 24, 32, 48.
- Radius: 6 controls, 10 panels. Full rounding for avatars only.
- Shadow: overlays only. Elsewhere a 1 px border or space.
- Motion: 120–180 ms, for state change only; off under reduced-motion.
- Focus: 2 px brand outline with 2 px offset, always visible.
- Icons: Lucide, 16 or 20 px, beside a label or with an accessible name.

**Client pages are softer** than admin pages, as the founder chose on 2026-12-12 (ADR-039). Content sits in white panels: 20 px radius, faint shadow, no border, never one inside another. Page titles are 34 px (24 on phones), buttons are pills, inputs have a 12 px radius, and list rows and projects are tapped whole, with a chevron instead of an underline. Links inside sentences keep their underline. The pieces are in `src/components/shared/client-look.tsx`. Sign-in and admin pages keep the rules above.

## 4. Layout

Breakpoints: 640, 1024, 1280. Client content up to 880 px; admin full width. Client mobile uses a bottom bar (Overview, Projects, Approvals, Notifications, More); admin mobile uses a drawer. Tables become lists under 640 px. Touch targets at least 44 px on client pages.

Client overview, mobile:

```
Good morning, {name}
[ ! Homepage design needs your approval     Review ]

{Project name}                     In progress · 50%
Done ●──●──◉──○──○  Next: Testing
Now: Building your product pages
Expected by {date} · Led by {lead}

Latest update   {title}, {date}
```

## 5. Components

Button, input, select, table, dialog, menu, sidebar, bottom bar, milestone rail, progress line, notification row, approval panel, avatar group, empty, error, skeleton. Each defines default, hover, focus, disabled, loading and error states as relevant. Empty states say what will appear and who acts next. Errors say what happened and what to do.

## 6. Not allowed

Purple or multicolour gradients; glow; glassmorphism; hero headings in app pages; identical card grids; icon tiles above headings; nested cards; decorative icons; meaningless charts; statistic tiles without an action; badge clutter; marketing copy; AI sparkle icons.

## 7. Accessibility

WCAG 2.2 AA target: semantic landmarks, labelled controls, errors linked to fields, dialog focus trapped and restored (or moved to the page's content if the button has gone), status announced, usable at 200% zoom, meaning never by colour alone. axe in E2E **plus** a manual keyboard pass; axe alone is not enough.

## 8. Review after each major page

Screenshots at 360, 768 and 1280 → critique → keyboard and axe → fix → log open issues in this file.

### Open design issues

From the Stage 1 review at 360, 768 and 1280 px:

- **Stage 5:** the phone "More" menu opens mid-screen; a sheet rising from the bar would be closer to the thumb.
- Hanken Grotesk is in use; the planned comparison with a second typeface was not done.
- The official logo is needed. A text wordmark and a placeholder icon stand in.
- Screen-reader testing by hand has not been done.

From Stage 2: sign-in, invitation and two-step pages were checked at all three widths with no open issues.

From Stage 3: admin and business profile screens were checked at all three widths. **Open:** the client list has no paging, so revisit past about 100 clients.

From Stage 9: notifications were checked at all three widths; the unread count was moved off the sidebar icon, where it touched the label. Updates moved under More on phones.

From Stage 8: approvals and the review centre were checked at all three widths with no open issues. The phone bar now shows Approvals.

From Stage 7: draft review and AI settings were checked at all three widths with no open issues. What to check comes before the words, and warnings are plain sentences.

From Stage 4: project, milestone, task and template screens were checked at all three widths. **Open:** the milestone editor is long on phones, and milestones are reordered with buttons rather than dragging.

From Stage 5: client workspace and staff update screens were checked at all three widths with no open issues. The phone bar shows Overview, Projects, Updates and More until approvals and notifications exist.

From Stage 6: the GitHub tab and integrations page were checked at all three widths with no open issues.
