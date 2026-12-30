# Request flow

[BranchCV](../README.md) · [Data model](data-model.md) · [Versioning](versioning.md)

Vercel serves the app. Once loaded, the React client calls Render directly using `VITE_API_URL`.

```mermaid
flowchart TB
    Browser["Browser"] -->|Load app| Vercel["Vercel · client/ · React + Vite"]
    Vercel -->|HTML, JS and CSS| App["React app in the browser"]
    App <-->|OAuth sign-in| Google["Google OAuth"]
    subgraph Render["Render · server/"]
        HTTP["Express · Helmet, CORS, rate limits, JSON"]
        Routes["Routes · auth and Zod where required"]
        Controllers["Controllers · ownership and input checks"]
        Services["Versioning, diff and comment services"]
        Models["Mongoose models"]
        Email["emailService.js"]
        HTTP --> Routes --> Controllers
        Controllers --> Services
        Controllers --> Models
        Services --> Models
        Controllers -->|Signup code| Email
    end
    App -->|Axios requests to /api| HTTP
    Controllers -->|Google token and identity checks| Google
    Models --> Atlas[("MongoDB Atlas")]
    Email -->|HTTPS POST /v3/smtp/email| Brevo["Brevo"]
    Brevo -->|Six-digit code| Inbox["User inbox"]
```

## Request boundaries

- **Sessions.** [Axios](../client/src/api/axios.js) reads a JWT from `localStorage` and sends `Authorization: Bearer …`. This avoids cross-site cookie configuration across Vercel and Render. A script running on the app origin can read the token, so XSS remains a risk. CORS allows the configured `CLIENT_URL`. The API checks identity and repository ownership separately.
- **Google.** The client sends an access token. The [auth controller](../server/controllers/authController.js) checks its audience via token info and fetches the profile. It also accepts an ID credential verified against `GOOGLE_CLIENT_ID`. Both paths require a verified email. A matching password account cannot be silently linked.
- **Shared reviews.** A share token grants access to one branch. [Share middleware](../server/middlewares/shareAuthMiddleware.js) checks expiry, revocation and role. Only reviewers can post as guests, and only against the shared head. The owner controls resolution and acceptance.
- **Proxy and limits.** [Express](../server/index.js) trusts one proxy hop only with `NODE_ENV=production` and `RENDER=true`. The hop count affects the client IP used for throttling. Counters live in process memory, reset on restart and are independent across instances.

| Requests per IP per minute | Limit |
| --- | ---: |
| All auth routes combined | 30 |
| OTP verification / resend, also subject to the auth limit | 10 / 3 |
| Shared view reads | 60 |
| Comment posts, including owner posts | 30 |

## Email signup

1. **Register** stores a bcrypt password hash and an HMAC-SHA256 of the email-bound code in [PendingSignup](../server/models/PendingSignup.js). [Brevo delivery](../server/services/emailService.js) uses an eight-second timeout. A successful request returns `202` without a session. On delivery failure the controller attempts to restore the previous record or remove the new one.
2. **Verify** checks expiry and attempts, compares hashes with `timingSafeEqual` and conditionally deletes the matching record before creating a user and returning a JWT (`201`). Only one request can consume that code. User creation is a separate write. A duplicate email returns `409`.

A code expires after 10 minutes or locks after five wrong guesses. Resend requires an unexpired signup and a 60-second cooldown. It replaces the code and resets attempts. The API checks expiry even if MongoDB has yet to remove the record. Password login and Google sign-in skip this flow.
