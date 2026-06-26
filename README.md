# Fyn Mobility Training Platform

Internal training platform for Fyn Mobility with role-based access (admin / manager / learner), module authoring, quizzes, progress tracking, and a structured 3-month probation training flow.

## Tech Stack

- **Framework:** [TanStack Start v1](https://tanstack.com/start) (SSR) on Cloudflare Workers
- **UI:** React 19, TanStack Router & Query, [shadcn/ui](https://ui.shadcn.com/) + Radix primitives
- **Styling:** Tailwind CSS v4 (via `@tailwindcss/vite`)
- **Build:** Vite 7, `@cloudflare/vite-plugin`
- **Backend:** Supabase (Postgres, Auth, Storage) with Row-Level Security
- **Validation:** Zod
- **Testing:** Vitest + Testing Library
- **Misc:** sonner (toasts), lucide-react, date-fns, react-hook-form

## Features

- Email/password and Google authentication
- Admin: users, groups, managers, modules, quizzes, assignments, progress dashboard
- Manager: scoped visibility to assigned groups
- Learner: assigned modules, quiz runner, progress tracking
- Probation: 3-month training tracks with month-by-month module unlocks
- User sync from external sheet

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) (recommended) or Node.js 20+
- A Supabase project (or use Lovable Cloud)

### Install

```bash
bun install
```

### Environment

Create a `.env` at the project root:

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<anon-or-publishable-key>
VITE_SUPABASE_PROJECT_ID=<project-ref>
```

### Develop

```bash
bun dev          # start Vite dev server
bun run build    # production build (Cloudflare Workers)
bun run preview  # preview the built app
bun run lint     # ESLint
bun run format   # Prettier
bun test         # Vitest
```

## Project Structure

```
src/
  routes/                    # File-based routes (TanStack Router)
    __root.tsx               # Root layout + head/meta
    _authenticated/          # Protected routes (admin, learning, profile)
    api/public/              # Public HTTP endpoints (webhooks, cron)
  components/
    ui/                      # shadcn/ui primitives
    learning/                # QuizRunner and learning UI
  lib/
    *.functions.ts           # createServerFn RPCs (client-safe imports)
    *.server.ts              # Server-only helpers (never imported by client)
    auth-context.tsx, i18n.tsx, utils.ts
  integrations/supabase/     # Auto-generated client + auth middleware
  styles.css                 # Tailwind v4 entry + design tokens
supabase/
  migrations/                # SQL migrations (RLS, policies, grants)
wrangler.jsonc               # Cloudflare Workers config
vite.config.ts               # Vite + TanStack Start config
```

## Backend & Security

- All `public` tables have RLS enabled with explicit `GRANT`s per migration.
- User roles are stored **only** in `public.user_roles` (never on profiles) and checked via a `SECURITY DEFINER` `has_role()` function to avoid RLS recursion.
- The Supabase **service role key is server-only** and must never be shipped to the browser. Server-side admin access goes through `src/integrations/supabase/client.server.ts`, loaded via dynamic import inside server function handlers.
- Authenticated server functions use the `requireSupabaseAuth` middleware; the client-side `attachSupabaseAuth` middleware in `src/start.ts` forwards the bearer token.

## Deployment

The app is built for Cloudflare Workers via `@cloudflare/vite-plugin` and `wrangler.jsonc`. It is deployed and managed through [Lovable](https://lovable.dev):

- Preview: `https://id-preview--<project-id>.lovable.app`
- Published: `https://fynguide.lovable.app`

Changes pushed to this repo sync back to the Lovable project (bidirectional GitHub sync).

## License

Internal — © Fyn Mobility. All rights reserved.
