# expenses

Shared expense tracking app with support for multiple personal and shared
sheets.

| Main data table         | Add transaction dialog         |
| ----------------------- | ------------------------------ |
| ![Main data table][i01] | ![Add transaction dialog][i02] |

[i01]: ./docs/01-home.webp
[i02]: ./docs/02-add-transaction.webp

## Summary

The primary motivation for building this app was to consolidate my expense
tracking across different apps for personal and shared expenses. I was using a
simple iOS app to enter my personal expenses, while also manually copying over
expenses from shared expense tracking apps/web apps.

This app gives you a unified view of how much you _spent_, regardless of whether
you spent it directly or somebody paid on your behalf.

It's also designed to not be linked directly to bank or debit/credit card
transactions, as that required a lot of manual fixing up of categories or
descriptions, in my experience.

[ecb_data]: https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html

## Features

- Installable mobile app with offline capability (PWA)
- Themes and light/dark/system mode
- Push Notifications for shared transactions
- Multi currency support with automatic conversion ([ECB data][ecb_data])
- Split transactions evenly, or by participants, shares, percentages, or exact
  amounts
- Schedule personal transactions on a monthly or weekly schedule
- Settle up with automatically calculated amounts
- Expense import (CSV) and export (CSV/JSON)

## Built with

- React, Vite, Tailwind CSS, Radix/shadcn, Motion
- TanStack Query
- BullMQ, Prisma, Postgres
- Playwright, Vitest
- oxlint, Prettier

## Initial dev setup

> [!TIP]
> If using GitHub Codespaces or a Dev Container, skip to step 3.

1. Install dependencies, and configure local environment variables

   ```sh
   pnpm install
   pnpm be prepare:local
   ```

2. Start the app and its services, Storybook, and the type checker, with
   [mise](https://mise.jdx.dev)

   ```sh
   mise dev
   ```

   - App: <http://localhost:5173>, or with OrbStack, also on <https://web.expenses-dev.orb.local>
   - Prisma Studio, to explore and edit the database, on <http://localhost:5555>
   - Mailpit, to read sent emails, on <http://localhost:8025>
   - Dex, to test OAuth. Login with `user@example.com` and `password1234` (see `infra/dex.yml`)
   - Storybook: <http://localhost:6006>

   Restart it to apply changes to the Prisma schema or migrations. To only start
   the app and its services, use `mise dev:app`.

3. Optional: Generate demo data

   The services must be running

   ```sh
   pnpm be prepare:demo
   ```

   Login as `user@example.com` with an email OTP (see Mailpit above), or through
   Dex (see `packages/backend/bin/demo.ts` for more details)

## Releases

[release-please](https://github.com/googleapis/release-please) keeps a release
PR open with the next version and its changelog. Merging it publishes that
version of both images:

- `ghcr.io/nihalgonsalves/expenses`: the app
- `ghcr.io/nihalgonsalves/expenses-migrate`: runs the database migrations

`feat`, `fix`, `perf`, `revert`, `security` and `build` commits trigger a release. Others, such as `chore`, don't.

## Additional deployment setup

Docker build args:

- VITE_GIT_COMMIT_SHA
- VITE_ENV_NAME
- VITE_SENTRY_DSN

Docker build secrets:

- SENTRY_AUTH_TOKEN
- SENTRY_ORG
- SENTRY_PROJECT
