# Contributing to Prezenta_facultate

Thank you for contributing! We welcome bug reports, documentation improvements, and pull requests.

## Development Workflow

1. **Fork & Clone** the repository:
   ```bash
   git clone https://github.com/<your-username>/Prezenta_facultate.git
   cd Prezenta_facultate
   npm install
   cp .env.example .env
   cp prisma/template.db prisma/dev.db
   ```
2. **Create a branch** for your change:
   ```bash
   git checkout -b feat/your-feature-name
   ```
3. **Make your changes** following the project's TypeScript strictness and clean architecture:
   - Keep attendee check-in (`/attend/[token]`) minimal and frictionless.
   - Preserve public tunnel isolation in `src/middleware.ts`, `src/lib/request-guard.ts`, and `src/app/page.tsx`.
   - Maintain `.xlsx` checkbox compatibility (`FeaturePropertyBag` + `xfComplement`) in `src/lib/excel.ts`.
4. **Verify before opening a PR**:
   ```bash
   npm test
   npm run lint
   npm run build
   ```
5. **Never commit** `.env`, `prisma/*.db` (except `prisma/template.db`), `bin/cloudflared*`, `.next/`, or `node_modules/`.
