# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Students of Dayananda Sagar University** preparing for placements: AI interview practice, the Haki intelligence chat, competency work, drives and rankings. New students create an account at `/sign-up`; a student account requires an operator-linked official record.
- **Placement officers** running drives, companies, categories, student rankings and the Friday assistant from `/placement`.
- **Recruiters (company users)** working drive requests in the company portal. They join only through an invitation link emailed by the placement office (`/join/company?token=…`).
- **Administrators** managing agent workflows from `/admin`.

## Product Purpose

DSU Agentic ERP is the university's connected campus system for placement preparation and placement operations. One sign-in routes every account to the workspace its role allows (`/login` → `/workspace`).

## Positioning

Built for one institution, DSU, rather than sold as a generic campus product: the campus itself (the architectural drawing of the university building and the official seal) is the identity.

## Operating Context

- The landing page (`/`) is a sign-in gateway with one short section on DSU's advancements (the AI Factory built with NVIDIA), then the access portal (owner direction, 2026-12-01; supersedes the 2026-11-19 "no feature sections" rule).
- The site is not indexed (`robots: noindex`); visitors arrive from the university, the placement office, or invitation emails.
- Hosted on Render as a Next.js 16 / React 19 web service; data passes through DSU-Backend; Supabase provides authentication.

## Capabilities and Constraints

- Entry routes: `/login` (all roles), `/sign-up` (new students), `/forgot-password`, `/join/company?token=…` (invited recruiters only).
- The landing page is the university's front door for the placement portal, after the owner's reference comp (2026-12-02): the campus at twilight full bleed; DSU logo and DSU × NVIDIA AI Factory in the top-left corner; tracked nav (Academics, Research, Campus, Admissions marked coming soon, Placements live) and [ Sign in ] top right; serif head with an italic last line; the four portals across the hero foot instead of figures. Below it, on #ECE8DC paper: the portal roles beside the students photograph, a student's four steps, the campus drawing, one night band for the AI Factory, the sign-in close, a night footer. No invented figures (no student, programme, lab or partner counts). No 3D, gradients-as-art, or scroll animation; hover states only.
- No generic GPU, chip or die imagery (owner, 2026-12-01).
- Sign-in, sign-up and password pages share the AI Factory look (`src/app/login/AuthShell.tsx`, `auth.css`). The student and placement portals keep their original look and light default; they only gain the "DSU × NVIDIA AI Factory" label in the sidebar (`src/app/factory-mark.css`). No dark default for the placement officer (owner, 2026-12-01).
- Motion uses GSAP ScrollTrigger and Lenis; reduced-motion visitors get a static layout.

## Brand Commitments

- Official Dayananda Sagar University logo and seal (`public/assets/college/dsu-official-logo*.png`, `dsu-seal-crest.png`) are used unaltered in form. The landing page may re-tone the seal (for example, sand lettering on charcoal in `dsu-seal-carved.png`) but never redraws it; the header always carries the official lockup in its own colours.
- Palette is pinned by the owner: **white ground, near-black ink, neutral greys**. NVIDIA green (#76B900) appears only in the "DSU × NVIDIA AI Factory" mark and on a few cores in the 3D package; nothing else is green (2026-12-01; replaces charcoal and sand, and a short-lived black version).
- Product name: "DSU Agentic ERP".

## Evidence on Hand

- Architectural illustration of the DSU building: `public/assets/college/grand-exploded-reference.png` (+ 2x/4x WebP).
- No testimonials or customer logos exist; none may be invented. The only figures used are from DSU's public AI Factory announcement (Feb 2026): NVIDIA DGX B200 / Blackwell systems, six Centres of Excellence, a goal of skilling about 20,000 students. DGX B200 specifications on the page are NVIDIA's published ones: 8 Blackwell GPUs, 1,440 GB GPU memory, two 5th-gen NVLink switches at 14.4 TB/s, 10U; Investment amounts (₹175 Cr) are deliberately not shown (owner, 2026-12-01); a "160 GPUs" count appears in one source only and is not used.

## Product Principles

1. The front door gets people to their workspace; everything on it serves sign-in.
2. The campus is the identity: the real building and seal, not generic education imagery.
3. Claims stay true: no invented numbers, features or endorsements.

## Accessibility & Inclusion

Keyboard access, a skip link, visible focus and a reduced-motion path are existing commitments to preserve.
