# Security Policy

## Supported versions

| Version | Supported |
| :------ | :-------- |
| 1.x     | ✅        |

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Use GitHub's private
[security advisory](https://github.com/huayuehua15-netizen/yin-shi/security/advisories/new)
flow instead. Include:

- the affected endpoint or component,
- a minimal reproduction (request payload or file sample),
- the impact you believe it has.

You can expect an initial response within 72 hours. Once a fix is ready, the
advisory will be published with credit unless you prefer to stay anonymous.

## Security model

Cadence is designed to run as a **single-tenant, self-hosted demo**:

- Recordings, transcripts, coaching notes, and exports stay on the host filesystem
  (`CADENCE_DATA_DIR`). Nothing is uploaded anywhere except to the AI provider you
  explicitly configure.
- API keys are read from the server environment only. They are never embedded in
  the client bundle or returned by any endpoint.
- Uploaded audio is validated by extension/MIME, capped at 25 MB, stored under a
  sanitized filename, and streamed through a path-traversal-guarded handler.
- `X-Content-Type-Options`, `Referrer-Policy`, and a restrictive `Permissions-Policy`
  are set on every response; API responses are marked `Cache-Control: no-store`.
- **Authentication is opt-in.** Set `CADENCE_AUTH_USER` and `CADENCE_AUTH_PASSWORD` to
  put the whole app behind HTTP Basic auth (constant-time credential comparison, health
  probe exempt). Without both variables the API is open and the server logs a warning at
  boot. This is a single shared credential, not a user account system.
- State-changing requests are rejected when `Origin` / `Sec-Fetch-Site` indicates another
  site, and the three provider-spending endpoints are rate-limited per IP. Behind a proxy,
  set `CADENCE_TRUST_PROXY=1` so both features see the real client address.

## Out of scope

- Denial-of-service through oversized or malformed audio beyond the documented
  25 MB limit.
- Issues that require a compromised host or a leaked `GEMINI_API_KEY`.
- Prompt-injection content inside transcripts that only affects coaching text
  quality, not code execution.
