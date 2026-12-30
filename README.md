# felloff

An open-source auth service in TypeScript, built from scratch to learn auth properly.

## Status

This is a learning project. It is not production-ready. Do not deploy it to protect real users.

## v1 scope

- **Email + password signup/login**: accounts with passwords hashed using argon2id.
- **Cookie-based sessions**: server-side sessions referenced by a secure, HTTP-only cookie.
- **Tokens**: short-lived JWT access tokens, a JWKS endpoint publishing signing keys, and refresh tokens that rotate on each use.
- **Social login**: sign in with GitHub and Google, acting as an OAuth 2.0 / OIDC client.
- **TOTP MFA, email verification, password reset**: authenticator-app second factor, confirming email ownership, and a token-based reset flow.
- **OIDC provider**: other apps can use this service to sign users in via OpenID Connect.

## Non-goals (v1)

- **SAML**: large, XML-heavy spec; out of scope to keep v1 focused.
- **Passkeys / WebAuthn**: worth doing, but deferred until the core flows are solid.
- **Multi-tenancy**: adds isolation and config complexity across every feature; single-tenant keeps scope small.

## Stack

- Node 26 LTS
- TypeScript (strict, ESM)
- pnpm
- Hono
- Postgres + Drizzle
- Vitest
- GitHub Actions
- Docker

Crypto uses argon2id, jose and node:crypto. No homemade crypto primitives.

## Getting started

Needs Node 26 (see `.nvmrc`), pnpm 12+ and Docker.

```sh
git clone https://github.com/Phe0/felloff.git
cd felloff
pnpm install
cp .env.example .env
docker compose up -d --wait # Postgres and Mailpit
pnpm dev
```

Check it is running:

```sh
curl http://localhost:3000/health # {"status":"ok"}
```

Mailpit, the local test inbox, is at http://localhost:8025. The app does not send email yet.

## Security

See [SECURITY.md](SECURITY.md) for how to report vulnerabilities.

## Notes

Learning notes live in [docs/notes/](docs/notes/).

## License

Apache-2.0. See [LICENSE](LICENSE).
