# Releasing specgate

The publish path has several moving parts and a couple of one-time setups
that are still outstanding. This file is the list.

## One-time setups still outstanding

- [ ] **JSR scope `@aazh2026`.** Does not exist yet; `deno publish` refuses
      without it. Create it once at
      <https://jsr.io/new?scope=aazh2026&package=specgate&from=cli>.
      The `publish-jsr` workflow skips the publish until the scope exists, so
      this does not block a release — it only means JSR stays empty.

- [ ] **npmjs.org account.** The npm package `specgate-cli` already exists
      (published 0.1.4 and 0.1.7) and the publish workflow uses npm's
      Trusted Publisher OIDC path, so no long-lived token is needed in CI.
      The local `~/.npmrc` token on this machine is expired (`npm whoami`
      returns E401) — that only affects manual local publishes, not CI.

## Release steps

1. Bump the version and commit.

   ```bash
   npm version 0.1.8 --no-git-tag-version
   git commit -am "release: 0.1.8"
   ```

   `package.json` is the source of truth for the version: `src/index.js`
   reads it at runtime so the published package can never drift from the
   tag.

2. Push the branch and open a PR. CI must be green — the release workflows
   all re-run the test suite before publishing.

3. Merge, then tag and push.

   ```bash
   git tag v0.1.8 && git push origin v0.1.8
   ```

4. Publish the GitHub release. This is what triggers the publish workflows —
   they listen for `release: published`, not for the tag.

   ```bash
   gh release create v0.1.8 --title "v0.1.8" --generate-notes
   ```

   **Bump the action pin in `.github/workflows/self-test.yml` only after
   this step.** The `published-action` job resolves
   `aazh2026/specgate@v<tag>`, and a pin to a tag that does not exist yet
   fails the job with "unable to find version" — a chicken-and-egg problem,
   because the release has not been made. See "Point the action pin at the
   new tag" below.

## What publishes where

| Workflow | Target | Needs |
|---|---|---|
| `publish.yml` | npmjs.org as `specgate-cli` | npm Trusted Publisher (configured) |
| `publish-jsr.yml` | jsr.io as `@aazh2026/specgate` | the JSR scope (not created yet) |
| `publish-gh-packages.yml` | GitHub Packages as `@aazh2026/specgate` | `packages: write` (automatic) |
| `publish-container.yml` | GHCR as a container image | `packages: write` (automatic) |
| `attach-tarball.yml` | the npm tarball as a release asset | `contents: write` (automatic) |

The release tarball is the install path that needs no account at all:

```bash
npx --yes --package=https://github.com/aazh2026/specgate/releases/download/v0.1.8/specgate-0.1.8.tgz specgate
```

## After the release

Check that the package is actually installable, because "the workflow went
green" and "the package works" are different claims:

```bash
npm view specgate-cli versions
npx --yes specgate-cli@<version> --version
```

### npm publish lag is real and it is long

Measured on v0.1.8:

| what | when it became available |
|---|---|
| `npm publish` prints `+ specgate-cli@0.1.8` | immediately |
| version metadata (`/specgate-cli/0.1.8`) answers 200 | ~3 minutes |
| **the tarball** answers 200, so `npm install` works | **~20 minutes** |

During that window `npm install specgate-cli@0.1.8` fails with
`No matching version found`, and a second publish attempt is refused with
`E409 Cannot publish over previously staged version`. Neither means anything
is wrong.

The `publish.yml` workflow now polls the tarball for about seven minutes and
fails the job if it never appears, so a green publish job means the package
is installable rather than merely accepted.

The `--provenance` flag is used, so the tarball carries a signed attestation
back to the workflow run.

### Point the action pin at the new tag

Once the release and tag exist, bump the pin in
`.github/workflows/self-test.yml`:

```yaml
        uses: aazh2026/specgate@v0.1.8
```

It must be done *after* the tag exists — a pin to a tag that has not been
created yet fails with "unable to find version".
