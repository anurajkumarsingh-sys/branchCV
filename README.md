# BranchCV

[![CI](https://github.com/anurajkumarsingh-sys/branchCV/actions/workflows/ci.yml/badge.svg)](https://github.com/anurajkumarsingh-sys/branchCV/actions/workflows/ci.yml)

Keep a base resume on `main`, fork a version for each role and review the changes before exporting a PDF. BranchCV stores Markdown revisions in MongoDB and lets reviewers suggest edits on individual lines.

[Live demo on Vercel](https://branch-cv.vercel.app) · [API on Render](https://branchcv.onrender.com) · [Health check](https://branchcv.onrender.com/api/health)

![Workspace with branch history, a Markdown draft and its LaTeX-style preview](docs/screenshots/01-workspace.webp)

[Architecture](docs/architecture.md) · [MongoDB data model](docs/data-model.md) · [Versioning and merge logic](docs/versioning.md) · [Full-size screenshots](docs/screenshots/)

## From one resume to a role-specific PDF

1. **Edit.** Start with Markdown or import a text-based PDF in the browser. Open Help for the Markdown cheat sheet. Preview Classic or LaTeX-style formatting and export through the browser print dialog. The Obsidian theme defaults to dark with a light toggle.
2. **Branch.** Fork `sde-backend` from `main`. Compare branches or individual commits in split or unified view. Restoring an earlier revision creates a new commit.
3. **Review.** Share one branch for 24 hours, 7 days or 30 days. A reviewer can suggest a replacement line. Accepting it creates a commit and resolves the comment.
4. **Sync.** Bring shared updates from the parent into the role-specific branch. Resolve conflicting lines in the editor before saving.

The screenshots use the local React app with synthetic resumes and intercepted API responses.

<details>
<summary><strong>Compare main and sde-backend</strong> · Split diff with word highlights</summary>

![Changed lines and words highlighted side by side](docs/screenshots/02-compare.webp)

</details>

<details>
<summary><strong>Peer review</strong> · Follow a suggestion from its original line</summary>

![Line seven selected with reviewer feedback, a replacement and Accept Suggestion](docs/screenshots/03-peer-review.webp)

</details>

<details>
<summary><strong>Merge conflict</strong> · Resolve competing edits from the parent</summary>

![Current and incoming changes with Cancel Merge and Save Commit controls](docs/screenshots/04-merge-conflict.webp)

</details>

## Engineering decisions

| Problem | Implementation |
| --- | --- |
| Compare revisions | [Myers diff](server/services/diffEngine.js) compares lines, then words in paired replacements. At edit depth 1,024 it replaces the unmatched middle to bound trace memory. The fallback preserves content but can produce a coarser diff. |
| Read older revisions | [Snapshots](server/services/versionService.js) at depths 0, 5, 10 and so on limit reconstruction to four first-parent hops. Replay still processes the document and deltas. |
| Keep branches independent | A fork shares history. [Three-way sync](server/controllers/commitController.js) uses the saved base and both heads. A merge adds `secondParentId` to the commit DAG. A conditional head update detects concurrent writes. |
| Keep comments attached | [Remapping](server/services/commentRemapper.js) follows unchanged lines, then looks for one unmatched trimmed anchor. Ambiguous re-indented copies make the comment outdated. Accepting that suggestion returns `409`. |

**Client** · [React 18, Vite 6, Tailwind CSS 3](client/package.json), `react-router-dom` `^7.18.8` ([locked to 7.18.8](client/package-lock.json)), Axios, PDF.js and react-to-print.

**Server** · [Node.js 24](.nvmrc), [Express 4, Mongoose 9 and Zod 4](server/package.json), MongoDB Atlas, Google OAuth and Brevo HTTP email delivery.

## Access and account security

- Express applies Helmet, an origin allowlist and per-IP limits for auth, shared reads and comment posts. Resume content is limited to 100 KiB and 3,000 lines.
- Email signup returns `202`. `PendingSignup` stores a bcrypt password hash and a keyed hash of the six-digit code. The code expires in 10 minutes, locks after five wrong attempts and can be resent after 60 seconds. Verification consumes it before issuing a Bearer JWT.
- Password sign-in and Google login skip signup OTP. Google requires a verified email and cannot silently link an existing password account.
- Owners can comment on first-parent history. Guest reviewers can only post against the current head of their shared branch. Revoked or expired links return `410`. View-only links cannot post.

## Run locally

Use Node.js 24.x, npm and a development MongoDB database. Run these commands from the repository root in Bash or Git Bash. `cp -n` preserves existing local files.

```sh
npm ci --prefix server
npm ci --prefix client
cp -n server/.env.example server/.env
cp -n client/.env.example client/.env
```

Use [server/.env.example](server/.env.example) and [client/.env.example](client/.env.example) as templates. Edit the local `.env` copies. Keep secrets server-side. Vite exposes `VITE_*` values to the browser.

| File | Settings |
| --- | --- |
| `server/.env` | `NODE_ENV=development`, `PORT=5000`, `CLIENT_URL=http://localhost:5173`, `MONGO_URI=mongodb://127.0.0.1:27017/branchcv_dev` |
| `server/.env` | Set a random `JWT_SECRET` of at least 32 characters outside tests. The example placeholder is rejected. `JWT_EXPIRES_IN=7d` |
| `server/.env` | Email signup needs `BREVO_API_KEY`, a verified `BREVO_SENDER_EMAIL` and `BREVO_SENDER_NAME`. Without delivery, signup returns `503`. |
| `client/.env` | `VITE_API_URL=http://localhost:5000/api` |
| Both | For Google login set `GOOGLE_CLIENT_ID` on the server and `VITE_GOOGLE_CLIENT_ID` on the client to the same OAuth client ID. Leave both empty to disable Google login. |

Generate a local secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Start each process in its own terminal.

```sh
npm run dev --prefix server
npm run dev --prefix client
```

Open `http://localhost:5173`. Check `http://localhost:5000/api/health` for the database state.

**Optional development seed.** Check `MONGO_URI` first. `npm run seed --prefix server` replaces the demo account and its repositories. Use a disposable development database only. The [seed script](server/scripts/seedDemo.js) contains the development login and refuses to run with `NODE_ENV=production`.

## Verification

```sh
npm run lint --prefix client
npm test --prefix client
npm run build --prefix client
npm run lint --prefix server
npm test --prefix server
```

The [client tests](client/tests/) cover draft and conflict guards. The [five server scripts](server/tests/) cover algorithms, schemas, auth, repositories and sharing. They skip `server/.env`, ignore `MONGO_URI` and use stubs by default. Google and email delivery are mocked.

For integration tests, set `TEST_MONGO_URI=mongodb://127.0.0.1:27017/branchcv_test` in the test process environment. [The guard](server/tests/testEnv.js) only accepts `mongodb://` on `127.0.0.1` or `localhost` with an optional port and a database ending in `_test`. Use a disposable database because tests synchronize indexes and delete fixtures.

[GitHub Actions](.github/workflows/ci.yml) targets pull requests into `main` and pushes to `main`. It runs lint, tests, the client build, a second server pass with MongoDB 8 and production dependency audits at the high threshold.

## API overview

[Express](server/index.js) mounts [these routes](server/routes/). The 25 method/path pairs include health. Protected requests use `Authorization: Bearer <JWT>`. Repository operations require ownership unless noted.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Public status, database state and uptime |
| POST | `/api/auth/register` | Start email signup |
| POST | `/api/auth/verify-signup-otp` | Verify email and create a session |
| POST | `/api/auth/resend-signup-otp` | Rotate a pending code |
| POST | `/api/auth/login` | Password sign-in |
| POST | `/api/auth/google` | Google sign-in or signup |
| GET | `/api/auth/me` | Current user |
| GET | `/api/repos` | List owned repositories |
| POST | `/api/repos` | Create a repository with an initial snapshot |
| GET | `/api/repos/:repoId` | Read repository and branches |
| DELETE | `/api/repos/:repoId` | Delete repository and related records |
| POST | `/api/repos/:repoId/branches` | Fork a branch |
| GET | `/api/repos/:repoId/branches/:branchId/commits` | List first-parent history |
| POST | `/api/repos/:repoId/branches/:branchId/commits` | Save a revision or resolved merge |
| POST | `/api/repos/:repoId/branches/:branchId/sync-parent` | Merge parent changes or return a conflict draft |
| GET | `/api/commits/:commitId` | Reconstruct a revision |
| GET | `/api/repos/:repoId/compare` | Compare `from` and `to` query values by branch name or commit ID |
| GET | `/api/repos/:repoId/branches/:branchId/comments` | Read comments, optionally at `commitId` |
| POST | `/api/repos/:repoId/branches/:branchId/comments` | Add feedback as owner or reviewer with `X-Share-Token` |
| PATCH | `/api/comments/:commentId/resolve` | Resolve or reopen |
| POST | `/api/comments/:commentId/accept-suggestion` | Apply a replacement line |
| POST | `/api/repos/:repoId/share` | Create a view or reviewer link |
| GET | `/api/repos/:repoId/shares` | List links and expiry status |
| DELETE | `/api/shares/:shareId` | Revoke a link |
| GET | `/api/share/:token` | Read the shared head and feedback with a valid token |
