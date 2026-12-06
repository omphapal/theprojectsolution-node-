# Google admin sign-in

The admin panel (`/admin/login`) signs people in with **Continue with Google**. Only Google accounts on the
authorized list can get in. Google's sign-in is free; nothing else (Firebase, Auth0, Clerk) is used.

## How it works

```
Browser ─► /backend/auth/google/start ─► Google account chooser ─► /backend/auth/google/callback ─► /admin
            (Next.js proxies /backend/* to the Spring Boot API at /api/*)
```

1. `start` stores a random `state`, `nonce` and PKCE verifier in the server session and redirects to Google.
2. Google sends the browser back to `callback` with a one-time code. The API checks `state`, then exchanges the code
   with Google **server-to-server** using the client secret and the PKCE verifier.
3. The API verifies the returned ID token: RS256 signature against Google's published keys, issuer
   (`accounts.google.com`), audience (your client ID), authorized party, expiry and nonce. The email is used only if
   Google marks it verified.
4. The account is matched by Google's stable account id (`sub`). On an account's first sign-in its authorized email
   is linked to that id; later, the same email arriving from a different Google account is refused.
5. The account must be active (enabled, not removed). Then the session id is replaced, an HttpOnly session cookie is
   set and the browser goes to `/admin`. Otherwise it returns to `/admin/login?error=denied`, which shows:
   "Access denied. Your Google account is not authorized to access this administration panel."

Signing in never creates an account. The browser never receives the client secret or any Google token, and nothing
the browser sends (an email, a role) is trusted. Every sign-in, refusal and account change is written to the audit log.

## Roles

| Role | Can do |
| --- | --- |
| OWNER | Everything, including Settings → Authorized accounts. Set only by `ADMIN_OWNER_EMAIL`. |
| ADMIN | Website content, projects, students and leads, requests, messages, reviews, analytics. No account management. |
| DEVELOPER | Developer tools (`/admin/developer`: health, migrations, sign-in configuration). No customer data, no account management. |

The API enforces these on every request (Spring Security, `SecurityConfig`); the menu only hides what a role cannot
open. A role change, a disable or a removal applies on the account's next request, including open sessions.

Protections: the primary owner (`ADMIN_OWNER_EMAIL`) cannot be disabled, removed or given another role from the
panel; nobody can change their own account; OWNER cannot be assigned from the panel; at least one active owner
always remains. "Remove" keeps the row (soft delete) so the audit history stays meaningful; adding the same email
again restores it.

## 1. Google Cloud Console (one time)

1. Open <https://console.cloud.google.com/>, create a project (for example "Project Solution Admin") or pick one.
2. Go to **APIs & Services → OAuth consent screen** (shown as **Google Auth Platform** in the new console) and choose
   **Get started**:
   - App name: `The Project Solution Admin`; user support email: the owner's address.
   - Audience: **External**.
   - Contact information: the owner's address. Accept the policy and create.
3. **Data access** (scopes): add `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. These are
   non-sensitive scopes, so Google's app verification is not required.
4. **Audience**: while the app is in **Testing**, only the listed test users can sign in. Either add the owner and
   every admin/developer as test users, or choose **Publish app**. Publishing is safe here: anyone can *try*, but the
   API only lets authorized accounts in.
5. **Clients → Create client** → Application type **Web application**, name `Admin sign-in`.
   - Authorized JavaScript origins (optional; the flow is server-side): `http://localhost:3000`,
     `https://www.theprojectsolution.in`
   - **Authorized redirect URIs** (must match exactly, including `www` and no trailing slash):
     - `http://localhost:3000/backend/auth/google/callback`
     - `https://www.theprojectsolution.in/backend/auth/google/callback`
6. Create, then copy the **Client ID** and **Client secret**. Keep the secret private.

The redirect URI the API uses is `FRONTEND_URL + /backend/auth/google/callback` (override with
`GOOGLE_REDIRECT_URI`). Admin → Developer tools shows the exact value the server is using.

## 2. Server environment

Set these for the Spring Boot API only (`backend/.env` locally, the host's secret settings in production). Never put
them in `NEXT_PUBLIC_*` variables or commit them.

```properties
GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-...
ADMIN_OWNER_EMAIL=owner@gmail.com
# Optional developer account, created disabled; the owner enables it later.
ADMIN_DEVELOPER_EMAIL=omphapal181@gmail.com
ADMIN_DEVELOPER_ENABLED=false
# true keeps username/password sign-in for existing password accounts; false = Google only.
ADMIN_PASSWORD_LOGIN=true
```

Production also needs `FRONTEND_URL=https://www.theprojectsolution.in` and `SESSION_COOKIE_SECURE=true`.
Restart the API after changing them. On start it creates or re-activates the owner account; it never logs email
addresses or secrets.

Use the site on the same host as `FRONTEND_URL` (redirect `theprojectsolution.in` to `www.` at the reverse proxy).
The sign-in cookie belongs to the host where sign-in started, so starting on another host ends in "That sign-in
attempt expired".

## 3. Everyday tasks (owner)

- **Authorize the owner**: set `ADMIN_OWNER_EMAIL` and restart the API. Then Continue with Google with that account.
- **Add `omphapal181@gmail.com`**: with `ADMIN_DEVELOPER_EMAIL` set it already appears, disabled, in Settings →
  Authorized accounts; choose **Enable**. Without the variable, enter the email under **Add an account**, choose
  **Developer** (or **Admin**) and **Authorize account**.
- **Change a role**: use the role menu on the account's row and confirm. It applies on their next click.
- **Revoke access**: **Disable** (pause; can be enabled again) or **Remove** (revoke; the email can be added again
  later). Either ends their open session immediately.
- **Change the owner**: change `ADMIN_OWNER_EMAIL` and restart. The new address becomes the protected owner; the
  previous owner stays an OWNER until the new owner changes or removes them.

## Troubleshooting

| Message on the sign-in page | Cause |
| --- | --- |
| Access denied. Your Google account is not authorized… | The Google account is not on the list, is disabled or removed, or its email is not verified by Google. |
| Google sign-in is not set up on the server yet | `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` is missing. |
| That sign-in attempt expired… | The attempt was started in another tab, took too long, or started on a different host than `FRONTEND_URL`. |
| Google sign-in could not be completed | Google refused the code or the ID token failed a check. The API log says which check. |
| Google shows `redirect_uri_mismatch` | The Console's redirect URI differs from the one in Developer tools. |
