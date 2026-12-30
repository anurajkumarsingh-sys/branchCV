# BranchCV | Phase 1A

Local branch `fix/security-and-integrity` starts at `5a689fc`.
Local backup tag `backup/pre-polish` points to the same starting commit.

## Changes

- Tests ignore the app's .env and use MongoDB only with an explicit TEST_MONGO_URI.
- Production seeding is blocked. Seed logs omit the password and review link.
- Auth rejects silent Google linking and registration passwords over 72 UTF-8 bytes.
- Helmet, per-IP limits and sanitized error logs protect the API.
- Reviewers target the shared head. Owners can comment on first-parent history.
- Public responses expose selected fields. Manual merges require the current parent head.
- Duplicate anchors, insertion ranges and large diff memory use are handled.
- Workspace guards drafts and conflict markers. Compare cancels stale requests.
- A temporary session check failure keeps the token and offers a retry.

## Verification

- 84 checks passed across all five server scripts using schema checks and in-memory stubs.
- Client production build passed with a PDF chunk size warning.
- Local checks covered throttling, headers, log redaction, startup guards and client handlers.
- Live MongoDB, browser PDF output and deployed services remain untested.

## Before deployment

- Configure a random JWT_SECRET of at least 32 characters and verify Render proxy routing.
- Resume limit is 100 KiB and 3,000 lines. Large diffs may show a block replacement.
- Email OTP is reserved for Phase 1B.
