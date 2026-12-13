# Alex Coker — Portfolio

A faithful recreation of [alexcoker505.github.io](https://alexcoker505.github.io/),
rebuilt on a modern stack while preserving the original's visual design, content,
layout, responsiveness, and interactive behavior.

**Stack:** Next.js (App Router) · TypeScript · Tailwind CSS · static export for GitHub Pages.

---

## Overview

A light, minimal academic homepage with a fixed left sidebar (headshot, name, icon
links, page tabs) on desktop and a top bar + slide-down menu on phones (≤ 768px).
Each section is its own route: **Home** (bio, optional callout, recent updates, CBF
sandbox), **Research**, **Publications** (grouped by year, with BibTeX), **Projects**,
**Awards**, **Outreach**, and **Contact**. Old single-page hash links
(`/#research`, …) redirect to the matching page.

All internal links are plain `<a href={asset(...)}>` rather than `next/link`: in this
static export, Link's prefetch requests a `__PAGE__.txt` path the build doesn't
write, which 404s.

## Project structure

```
.
├── public/
│   ├── .nojekyll                 # disables Jekyll so /_next assets are served
│   └── assets/                   # images, videos, CV (served as-is)
├── scripts/
│   ├── write-last-updated.mjs    # prebuild: footer "Last updated" date
│   └── verify-cbf.ts             # CBF sandbox checks (npm run verify:cbf)
├── src/
│   ├── app/
│   │   ├── globals.css           # base styles, focus ring, animations, --cbf-* canvas colors
│   │   ├── layout.tsx            # <html>, fonts, sidebar shell, default SEO metadata
│   │   ├── page.tsx              # /: bio, callout, recent updates, CBF sandbox
│   │   ├── research/page.tsx     # /research
│   │   ├── publications/page.tsx # /publications (year groups, BibTeX)
│   │   ├── projects/page.tsx     # /projects
│   │   ├── awards/page.tsx       # /awards (timeline)
│   │   ├── outreach/page.tsx     # /outreach
│   │   └── contact/page.tsx      # /contact
│   ├── components/
│   │   ├── SiteNav.tsx           # desktop sidebar + mobile top bar/menu (client)
│   │   ├── Icons.tsx             # inline SVG icons (mail, GitHub, LinkedIn, CV)
│   │   ├── Footer.tsx            # "Last updated" footer
│   │   ├── Card.tsx              # text + media entry layout
│   │   ├── CardMediaView.tsx     # picks video / image / slideshow media
│   │   ├── AwardsTimeline.tsx    # compact awards timeline
│   │   ├── ObfuscatedEmail.tsx   # email assembled only after hydration
│   │   ├── home/                 # Updates, Callout, HashRedirect (legacy #hash links)
│   │   ├── pubs/                 # PublicationList, CopyButton
│   │   ├── CbfSandbox.tsx        # interactive CBF safety-filter sandbox (client)
│   │   ├── cbf/
│   │   │   ├── controls.tsx      # accessible segmented/slider/button controls
│   │   │   └── draw.ts           # canvas drawing; colors read from --cbf-* variables
│   │   ├── Reveal.tsx            # IntersectionObserver scroll-reveal (client)
│   │   ├── Section.tsx           # page header + divided list of entries
│   │   └── Slideshow.tsx         # prev/next image carousel (client)
│   ├── data/
│   │   └── content.ts            # all page content as typed data (single source)
│   └── lib/
│       ├── asset.ts              # basePath-aware URL helper (use for every internal href)
│       ├── site.ts               # nav tabs, active-route matching, legacy hash map
│       ├── metadata.ts           # per-page title/description/OG helper
│       ├── bibtex.ts             # builds @misc BibTeX from a publication entry
│       ├── useIsClient.ts        # "mounted" flag via useSyncExternalStore
│       └── cbf/                  # pure-TS sim + math (no React/DOM)
│           ├── types.ts          # params, state, world size
│           ├── barriers.ts       # braking-distance barrier, walls, soft-min
│           ├── qp.ts             # exact 2D QP (active-set enumeration)
│           ├── filter.ts         # CBF safety filter + max-brake fallback
│           ├── nominal.ts        # PD go-to-goal + repulsive penalty
│           ├── mppi.ts           # lightweight MPPI (CBF-filtered rollouts)
│           ├── presets.ts        # Open field / Narrow gap / Cluttered
│           └── sim.ts            # fixed-step simulation, status, editing
├── eslint.config.mjs             # ESLint flat config (next lint was removed in Next 16)
├── next.config.mjs               # static export + GitHub Pages basePath
├── tailwind.config.ts            # design tokens (colors, radii, timings, breakpoint)
└── .github/workflows/deploy.yml  # CI build + deploy to GitHub Pages
```

Other scripts: `npm run lint`, `npm run typecheck`, and `npm run verify:cbf`
(runs `scripts/verify-cbf.ts` directly with Node ≥ 23.6, which strips the
TypeScript types itself, so no tsx dependency is needed).

## Design system

Light palette, defined in `tailwind.config.ts`. Contrast ratios are measured on the
page background `#FAF9F7`; every text token passes WCAG AA (≥ 4.5:1) on `bg`,
`paper`, and `surface`.

| Token            | Value      | Use / contrast on bg |
| ---------------- | ---------- | -------------------- |
| `bg`             | `#FAF9F7`  | page background |
| `paper`          | `#FFFFFF`  | panels, buttons |
| `surface`        | `#F2F0EC`  | subtle fills (sandbox map box) |
| `border`         | `#E3DFD8`  | hairlines, dividers |
| `text-primary`   | `#1B1B1F`  | body, headings — 16.3:1 |
| `text-secondary` | `#57534E`  | supporting text — 7.3:1 |
| `text-faint`     | `#6F6A63`  | dates, captions — 5.1:1 |
| `accent`         | `#1F4E9C`  | links, active tab, focus ring — 7.6:1 |
| `accent-soft`    | `#EBF0F8`  | pressed/selected fills |
| `danger` / `warn` / `ok` | `#B42318` / `#8A5A00` / `#2F7D4F` | sandbox status |
| Fonts            | Inter (body) · Source Serif 4 (headings) · JetBrains Mono (dates, numbers) | via `next/font` |
| Radius           | 10px / 6px | |
| Mobile breakpoint| ≤ 768px (`md` starts at 769px) | |

Sandbox canvas colors live in `--cbf-*` CSS variables in `globals.css` and are read
at runtime, so restyling the map needs no code changes. Animations are subtle
(10px reveal, link underline) and switch off under `prefers-reduced-motion`.

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000
```

## Build (static export)

```bash
npm run build    # outputs a fully static site to ./out
npx serve out    # preview the production build locally
```

## Deployment — GitHub Pages

This repo ships a GitHub Actions workflow (`.github/workflows/deploy.yml`) that builds
the static export and publishes it to Pages on every push to `main`.

1. Create a new GitHub repository and push this project to its `main` branch.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main` (or run the workflow manually). The site deploys automatically.

**Base path is handled automatically:**

- For a **user/org page** repo named `your-username.github.io`, the site is served
  from the domain root — base path is empty.
- For a **project page** repo (e.g. `portfolio`), the site is served from
  `/<repo>` — the workflow sets `BASE_PATH=/<repo>` at build time so all asset URLs
  resolve.

To build for a project path locally:

```bash
BASE_PATH=/portfolio npm run build
```

## Assumptions & known limitations

These reflect the state of the **live source site** and are reproduced faithfully:

- **Placeholder project videos.** The three Projects cards embed YouTube iframes whose
  `src` is `https://www.youtube.com/embed/YOUR_VIDEO_ID` — a placeholder in the
  original. Replace the IDs in [`src/data/content.ts`](src/data/content.ts) with real
  video IDs when available.
- **Missing slideshow & outreach images.** On the live site, the Research slideshow
  images (`sandia1–3.png`, `unm1–3.png`) and `carnival_chemistry.png` return **404** —
  they are broken there too. The markup and slideshow controls are reproduced exactly;
  drop the real files into `public/assets/images/` to fill them in.
- **Available images** (`greengro.jpg`, `hack.jpg`, `design2_punks.jpg`,
  `gearmasters.webp`) were downloaded from the live site and included as-is.
- **Home callout and Contact "open to" line** are driven by `callout` and
  `contact.openTo` in `content.ts`; set `enabled: false` / an empty string to hide them.
- **Text-only card quirk preserved.** The "Wrestling Accomplishments" card has no media,
  so it occupies only the narrow media column in the original grid — reproduced as-is.

## Credit

Recreation of the publicly visible design and content of
[alexcoker505.github.io](https://alexcoker505.github.io/). All portfolio content and
images belong to their original author.
