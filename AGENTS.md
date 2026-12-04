# R&M Motors Manager — development rules

## Independence and safety
- This repository is the standalone development source. Do not require Lovable to build, run, or edit the application.
- Keep secrets out of Git. Commit only .env.example; never commit .env, service-role keys, access tokens, or AI provider keys.
- Do not connect production Supabase or apply migrations to production during local testing. Use a dedicated development/staging Supabase project.
- Review every database migration and RLS policy before applying it. Preserve tenant isolation with taller_id and server-side validation.
- Never expose private customer data, internal notes, diagnostics, payment state, or prices on public vehicle QR pages.
- Preserve existing vehicle QR tokens and the /historial/$token route.
- AI suggestions are drafts only. A human must approve quotes, payments, messages, warranty decisions, and all sensitive actions.

## Product rules
- Multi-tenant isolation: every business table is scoped to taller_id, with RLS policies and server-side validation.
- Roles (dueno, mecanico) are checked server-side; never trust client-supplied role or taller_id.
- Workshop creation must remain atomic and prevent users attaching themselves to another workshop.
- Logos and repair evidence remain private by default; only explicitly approved assets may be exposed to customers.
- Signed-in app lives under src/routes/_authenticated/panel/*; /configurar is the onboarding step when the user has no taller.
- UI copy is Spanish (Argentina, voseo).

## Engineering
- Keep money calculations decimal-safe and define rounding rules.
- Add unit tests for domain logic and authorization tests for server/database behavior.
- Run bun test, bun run lint, and bun run build before considering a change verified.
- Do not claim tests/builds passed unless they were actually executed.