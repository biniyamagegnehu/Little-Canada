# Feature Modules (`src/features/`)

Each subdirectory under `src/features/` owns a single domain boundary of the Little Canada modular monolith:

- `auth/` — Staff authentication and session handling
- `menu/` — Café menu categories, items, and modifiers
- `tables/` — Café tables and QR code identifiers
- `table-sessions/` — Active customer table sessions
- `orders/` — Customer cart, order submission, and order lifecycle
- `kitchen/` — Kitchen display queue and preparation status updates
- `payments/` — Payment recording and settlement state

## Conventions

- Keep domain-specific types, validation schemas, helpers, and feature components inside the owning feature directory.
- Place only genuinely cross-feature UI primitives in `src/components/`.
- Place application-wide configuration, constants, error classes, and generic utilities in `src/lib/`.
- Route files in `src/app/` should remain thin entry points that compose feature modules.
