---
name: DSU Agentic ERP — the placement portal's front door
description: After the owner's reference comp (2026-12-02). Governs the landing page (/) and the account pages.
colors:
  night: "oklch(22% 0.045 280) — the photograph's sky"
  night-deep: "oklch(17% 0.035 278) — footer, overscroll"
  ivory: "oklch(96.5% 0.012 85) — type on night"
  paper: "#ECE8DC (oklch 93.1% 0.017 92) — every section below the hero"
  ink: "oklch(21% 0.04 280) — type on paper"
  red: "oklch(62% 0.19 25) — the one signal: dots, the rule under bracketed links, the slash"
  nvidia-green: "the word NVIDIA only"
typography:
  display: "Newsreader 400, roman with an italic last line (next/font)"
  body: "Hanken Grotesk 400/500 (next/font)"
  labels: "IBM Plex Mono 400, uppercase, tracked 0.2em (next/font)"
---

# Design System: the placement portal's front door

## The reference

The owner supplied a comp (`Downloads/DSU Campus at Twilight.png`) and asked
for the page to match it. Its vocabulary is the system: the campus at twilight
full bleed; a serif head whose last line is italic; tracked capitals for nav
and labels; bracketed mono actions (`[ SIGN IN ]`) over a short red rule; red
dots; thin vertical rules between items in the hero's foot.

## Page (a scroll story)

1. **Hero**: the campus at twilight; head, one sentence, two buttons. On scroll
   the photograph shrinks into a rounded frame and the copy lifts away.
2. **For students**: sticky head with the internship photograph; a red rail
   fills and each of four steps comes into focus.
3. **Campus** (`CampusSlideshow.tsx`): courtyard, the NVIDIA AI centre, colonnade; a new
   photograph every 3 s (crossfade and slow drift), progress ticks, previous,
   next and pause. Always advances (owner's call), waiting only off screen or
   in a hidden tab.
4. **AI Factory** (charcoal band): head left, innovation labs photograph and
   three facts right.
5. **Close**: the twilight photograph opening to full width; footer.

**Colour:** night is a warm charcoal (oklch L 14.5 to 19, chroma 0.006, hue
75), never navy. Paper #ECE8DC. One red signal.

**Header:** never a rule. Each section declares `data-nav` (clear, light,
dark); the header takes that theme as the section passes under it: clear over
the hero, paper with the dark logo over paper, night over night.

## Spacing (one system)

`--cp-section` between sections, `--cp-split-gap` in every 7:5 split,
`--cp-head-gap` inside a head (label, heading, lede), `--cp-block-gap` from a
head to its content and to its action, `--cp-row` in every ruled row. Every
block starts on the container edge. Add sections with these, never new values.

## Motion

`src/components/campus/LandingMotion.tsx`: GSAP ScrollTrigger with Lenis on
GSAP's ticker; desktop scenes inside `matchMedia('(prefers-reduced-motion:
no-preference) and (min-width: 768px)')`. The load settle stays in CSS on the
hero media wrapper (CSS keyframes outrank GSAP inline styles, so never put a
keyframe animation on an element GSAP moves). Measured: 60 fps, 0 missed frames
scrolling the whole page (Iris Xe, 1440 x 900 at 1.5x).

## Rules

- Only the placement portal is live; anything else says "coming soon" and is
  not a link.
- Never invent figures (students, programmes, labs, partners).
- Photographs are the university's own (`public/assets/landing/photos`, see
  `SOURCE.md`). The twilight file was cleaned of the comp's baked-in text by
  `scripts/clean-twilight.py` (text masks only; the building is untouched).
- Static: no 3D, no scroll animation, no gradient art. Hover and focus only;
  transitions 250 to 450 ms on colour and transform.
- Base element rules sit in `:where(.cp)` so component classes always win
  (a `.cp a` rule once hid the button text).

## Files

| Surface | Files |
| --- | --- |
| Landing `/` | `src/app/page.tsx`, `src/app/campus.css`, `src/components/campus/CampusNav.tsx`, `CampusLanding.tsx`, `src/app/fonts.ts` |
| Account pages | `src/app/login/AuthShell.tsx` (twilight photograph), `src/app/login/auth.css` |
| Portal sidebar label | `src/components/factory/FactoryMark.tsx`, `src/app/factory-mark.css` |
