# Project foundation

## Architecture
- Next.js App Router with server components by default.
- Locale segment is the root layout; public pages are served beneath `/bg`, `/en`, `/el`, or `/sr`.
- Shared components live in `src/components`; route handlers compose those components.
- Brand, feature flags, locales, and site metadata configuration live in `src/config`.
- Typed local catalog data is separated from presentation in `src/data`, `src/types`, and `src/services`.
- No database, authentication, payment, cart, mail delivery, analytics, or tracking integration is present.

## Catalog data
The Phase 00 source archive is incomplete. Catalog arrays are intentionally empty. Category names and IDs are the categories observed in the public navigation; they do not imply stock availability. No sample machines or stock counts are shown. Contact details are copied from the source website and must be reconfirmed before launch.

Set NEXT_PUBLIC_COPYRIGHT_YEAR at build time when the calendar year changes.
