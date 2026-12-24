# BranchCV

Git-style version control and peer review for resumes. Instead of maintaining folders full of `Resume_Final_v3.pdf`, BranchCV lets students keep one clean `main` resume, fork lightweight branches per target role (`sde-backend`, `analyst-role`), diff revisions word-by-word, and share expiring links for anchored senior feedback.

## Live Demo
- Frontend (Vercel): _add URL after deploy_
- Backend API (Render): _add URL after deploy_
- Health Check: `<render-url>/api/health`

## Architecture
- `client/` — React 18 (Vite), Tailwind CSS (Light default + GitHub Dark), React Router v6, Axios (`Authorization: Bearer` JWT, zero third-party cookies), `@react-oauth/google`, `react-to-print` + `print.css` (selectable-text ATS PDF export).
- `server/` — Node.js, Express, Mongoose (MongoDB Atlas), `bcryptjs`, `jsonwebtoken`, `google-auth-library`, `zod`.
- Separate deployments: `client/` deploys independently on Vercel and `server/` deploys independently on Render.

## Core CS & DSA Highlights
- **Myers Line & Word Diff (`server/services/diffEngine.js`):** Prefix/suffix-trimmed `O((N+M)D)` shortest edit script reused for both line-level diffs and inline word-level emphasis, plus lossless run-length delta encoding/application (`splitLines` / `joinLines` round-trips empty lines, trailing newlines, and `\r\n` exactly).
- **Hybrid Snapshot + Delta Storage (`server/services/versionService.js`):** Every 5th commit (`depth % 5 === 0`) stores a full Markdown `snapshotContent`; intermediate commits store only structured deltas relative to `parentId`. Reconstructing any commit walks back at most 4 parent pointers (`O(K)`).
- **DAG Branching & 3-Way Sync:** Branches are `O(1)` pointers storing `parentBranchName` and `baseCommitId`. `sync-parent` performs a hunk-based 3-way merge (`diff3`-style prefix/suffix trimming): clean non-overlapping updates (like updating CGPA on `main`) auto-commit with `secondParentId`, while conflicting edits emit `<<<<<<< current` / `=======` / `>>>>>>> incoming` markers for manual resolution.
- **Anchored Inline Comment Remapping (`server/services/commentRemapper.js`):** Maps comments forward across commits using Myers equal-line mappings, falls back to nearest trimmed `anchorText` when lines move or re-indent, and marks comments `Outdated` when the anchored line is removed.

## Local Setup

### 1. Install dependencies
```bash
npm install --prefix server
npm install --prefix client
```

### 2. Configure environment files
Copy `.env.example` to `.env` in both folders:

`server/.env`:
```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGO_URI=<your-mongodb-atlas-uri>
JWT_SECRET=<64-char-random-hex>
JWT_EXPIRES_IN=7d
GOOGLE_CLIENT_ID=<your-client-id>.apps.googleusercontent.com
```

`client/.env`:
```env
VITE_API_URL=http://localhost:5000/api
VITE_GOOGLE_CLIENT_ID=<your-client-id>.apps.googleusercontent.com
```

> Tip (Windows Node.js DNS): If `mongodb+srv://` fails locally with `querySrv ECONNREFUSED`, use the standard non-SRV `mongodb://` Atlas shard URI (from Atlas Connect) or set your IPv4 DNS to `8.8.8.8` / `1.1.1.1`.

### 3. Start both apps
```bash
npm run dev --prefix server
npm run dev --prefix client
```

### 4. Seed realistic demo data (optional)
```bash
npm run seed --prefix server
```
Creates an idempotent demo account (`demo@branchcv.dev` / `DemoPass@123`) with `main` (6 commits spanning 2 snapshots), `sde-backend` (ready to sync CGPA from `main`), `analyst-role`, realistic senior review comments, and an active reviewer share link.

## Verification Scripts
```bash
node server/tests/verifyAlgorithms.js
node server/tests/verifyDb.js
node server/tests/verifyAuth.js
node server/tests/verifyRepos.js
node server/tests/verifyCommentsAndShares.js
npm run build --prefix client
```

## API Overview
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `GET /api/auth/me`
- **Repos & Branches:** `POST/GET /api/repos`, `GET/DELETE /api/repos/:repoId`, `POST /api/repos/:repoId/branches`
- **Commits, Compare & Sync:** `GET/POST /api/repos/:repoId/branches/:branchId/commits`, `GET /api/commits/:commitId`, `GET /api/repos/:repoId/compare?from=&to=`, `POST /api/repos/:repoId/branches/:branchId/sync-parent`
- **Comments & Shares:** `GET/POST /api/repos/:repoId/branches/:branchId/comments`, `PATCH /api/comments/:commentId/resolve`, `POST /api/comments/:commentId/accept-suggestion`, `POST /api/repos/:repoId/share`, `GET /api/repos/:repoId/shares`, `DELETE /api/shares/:shareId`, `GET /api/share/:token`
- **Health:** `GET /api/health`
