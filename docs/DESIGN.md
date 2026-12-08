# Design system (read this before changing the look)

Edit the smallest thing that does the job. Most changes are one line in one of these places.

| Want to change | Edit |
|---|---|
| Colours (ink greys, line, text, accent default) | `src/app/globals.css` → `@theme` |
| Accent colour | Admin → Settings → Brand (made vivid in `src/app/layout.tsx`) |
| Buttons | `globals.css` → `btn`, `btn-primary`, `btn-ghost`, `btn-chrome` |
| Cards / panels | `globals.css` → `panel`, `panel-title` |
| Film grain, scene fades, grid lines | `globals.css` → `body::after`, `.scene-fade`, `.scene-grid` |
| Header, Explore menu, hover menus | `src/components/site-header.tsx` → `library`, `menus` arrays |
| Plan cards | `src/components/plan-card.tsx` (`TONES` = gradient per card) |
| Price headline (landing + /pricing) | `src/components/landing/price-headline.tsx` |
| Landing sections | `src/components/landing/*.tsx`, composed in `src/app/page.tsx` |
| Section background photo | `<Scene img=…>` in `landing/scene.tsx`; images in `public/landing/` |
| Inner-page top photo + grid | `src/components/page-backdrop.tsx` |
| Hero (headline, style cards, ASCII head) | `src/app/page.tsx` (top `<section>`) |
| Video-type bento (03) | `landing/video-types.tsx`: real clips from `public/showcase/` via `landing/clip.tsx` (plays only on screen); posters in `public/types/` |
| What's in the box | `landing/in-the-box.tsx`: gradient widget cards built in code (no images) |
| Footer (torn edge + dusk field photo) | `src/components/site-footer.tsx`; photo `public/landing/footer-field.webp` |
| Inner-page stat under the headline | `src/components/big-count.tsx` |
| Landing section heading | `landing/section-head.tsx` |
| Style page frames, filters, viewer | `src/components/taste-picker.tsx` |

## Rules
- Black base, one accent (purple). No glows or neon; depth comes from photos, grain and thin lines.
- Every word must earn its place: one headline, one short line at most, then the thing itself. No decorative pills.
- Show real work (showcase clips, style frames), never AI mock-ups of videos or generic AI 3D objects.
- No small section labels ("01 — Showcase"); the headline is enough.
- Background images: made with GPT Image 2.6 from a visual-director reference, calm empty side for text,
  edges fade to black (`Scene` does this). Save as WebP under 100 KB in `public/landing/`.
- New landing section = new file in `src/components/landing/`, then one line in `src/app/page.tsx`.
