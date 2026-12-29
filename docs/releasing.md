# Releasing to the stores

Merging the release-please pull request tags `vX.Y.Z` and runs
[release.yml](../.github/workflows/release.yml): `build` makes the zips,
`upload` attaches them to the GitHub release, and `publish` sends the same
zips to the stores:

- Chrome Web Store: `chrome-webstore-upload-cli` uploads
  `scalpel-<version>-chrome.zip` and submits it for review. The new version
  goes live once Google approves it.
- addons.mozilla.org: `web-ext sign --channel listed` uploads the unpacked
  `scalpel-<version>-firefox.zip` with `scalpel-<version>-sources.zip` as the
  source code (it holds `SOURCE_BUILD.md` for the reviewers). The version goes
  live once AMO approves it.

`publish` runs in the `store` GitHub environment and is the only job that can
read the store secrets. With a required reviewer on that environment, each
release waits for one click under the workflow run's **Review deployments**
before anything is sent. A store whose secrets are not set is skipped with a
notice on the run; the release itself still succeeds. If one store fails, the
other is still tried; **Re-run failed jobs** on the run retries the job. A
manual run of the workflow (rebuilding an existing tag) does not publish.

The listing text, screenshots and dashboard answers stay manual; see
[store/chrome-web-store.md](../store/chrome-web-store.md) and
[store/firefox-amo.md](../store/firefox-amo.md).

## One-time setup

The values below are secrets: paste them only into `gh secret set` (which
prompts for the value) or the dashboards, never into an issue, a commit or a
log.

### 1. The `store` environment

Create it before the first release that should publish. If a job names an
environment that does not exist, GitHub creates it without any protection.

1. Settings → Environments → **New environment**, name `store`.
2. Tick **Required reviewers** and add yourself. Leave **Prevent self-review**
   off, or you cannot approve your own releases.
3. Under **Deployment branches and tags**, choose **Selected branches and
   tags** and add `main`.

### 2. Chrome Web Store API

1. In the [Google Cloud console](https://console.cloud.google.com/), create a
   project (or pick one) and enable the **Chrome Web Store API**.
2. Under **Google Auth Platform**, configure the consent screen as
   **External**, add your Google account as a test user, then **Publish app**
   so its status is *In production*. A refresh token issued while the app is
   in *Testing* expires after seven days.
3. Under **Clients**, create an OAuth client of type **Web application** with
   the authorised redirect URI `https://developers.google.com/oauthplayground`.
   Note its client ID and client secret.
4. Get a refresh token from the
   [OAuth 2.0 Playground](https://developers.google.com/oauthplayground):
   in the settings (gear icon) tick **Use your own OAuth credentials** and
   enter the client ID and secret; authorise the scope
   `https://www.googleapis.com/auth/chromewebstore` with the account that owns
   the listing; then **Exchange authorization code for tokens** and copy the
   refresh token.
   [chrome-webstore-upload-keys](https://github.com/fregante/chrome-webstore-upload-keys)
   walks through the same steps with screenshots.
5. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole),
   note the extension ID (in the item's URL) and the publisher ID (under
   **Account**).

### 3. addons.mozilla.org API keys

On [Manage API Keys](https://addons.mozilla.org/developers/addon/api/key/),
signed in as the add-on's owner, generate credentials and note the JWT issuer
and JWT secret.

### 4. Secrets

Set each one on the `store` environment (not the repository), so no other job
can read it. Each command prompts for the value:

```sh
gh secret set CWS_CLIENT_ID --env store
gh secret set CWS_CLIENT_SECRET --env store
gh secret set CWS_REFRESH_TOKEN --env store
gh secret set CWS_EXTENSION_ID --env store
gh secret set CWS_PUBLISHER_ID --env store
gh secret set AMO_JWT_ISSUER --env store
gh secret set AMO_JWT_SECRET --env store
```

`gh secret list --env store` shows which are set, without their values.

## After a release

Approve the `publish` job, then check that it shows both stores as submitted
rather than skipped. When the reviews pass, check both listings show the new
version.
