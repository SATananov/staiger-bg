# PHASE 02.2 — Premium visual redesign

## Scope
This is a reviewable patch for the exact clean snapshot dated 2026-12-06, baseline a28d101f25aa28a4863538f0eab1001205f63830, branch feature/web-foundation. No dependencies, machine records, authentication, payment logic, database, production deployment or domain changes. Existing route structure and noindex staging policy remain intact.

## Implementation
- Shared sticky header, commercial sales navigation, compact utilities, mobile active shortcuts.
- Five localized hero slides, sales first; autoplay every seven seconds, manual selection pauses, hover/focus and reduced motion suspend auto rotation. No autoplay while a gallery dialog is open.
- Reusable VisualMedia: pointer hover zoom, native accessible dialog, keyboard escape, optional multi-image gallery navigation, top-right watermark overlay, demo marking. Category card image opens preview; caption/arrow navigates into category. Watermark is CSS/UI, not baked into downloadable photos.
- Modern surfaces, card proportions, focus styles, button transitions, type system with local OS fonts (no external font fetch), mobile breakpoints, and footer composition. Copyright standardized to STAIGER BG, not an asserted domain or registered trademark.
- Five new AI-generated illustrative panoramic crops and seven category crops from that image. Other categories use explicitly illustrative SVGs, not photographs of inventory. Existing low-res images retained on disk but no longer used on homepage cards. No fabricated inventory. Original raster logo background removed approximately; still not a production vector logo. Alpha-transparent favicon and touch/manifest icons, stable /icons paths.
- Cache Components and partialPrefetching temporarily disabled to isolate reported instant/prerender errors for invalid locale paths. No service worker introduced. Old browser service-worker requests may persist from browser state; do not assume resolved until locally checked.

## Validation performed in review container
- Source ZIP external SHA-256 verified; ZIP CRC passed.
- All TS/TSX source syntax transpilation checked with available TypeScript compiler; this is not full type checking. CSS parsed with PostCSS. SVG XML parsed. Icon alpha corners and ICO sizes checked. Asset references checked for category/slider mappings.
- Full dependency install, lint, Next build, HTTP and real browser runtime testing NOT executed here. Registry DNS unavailable (EAI_AGAIN) and dependencies not cached. Must run local checks before committing. ESLint 9 support limitation remains unchanged.
- Some original pages, category labels and commercial text remain untranslated outside Bulgarian; filters, actual inventory, legal content and form delivery remain deferred. No claim of production-ready catalog or completed responsive runtime matrix.
