# Build and maintain Oliva

This guide covers the local web preview, Electron testing and Windows x64 releases. For installation and everyday use, start with the [user guide](../README.md). For permissions and client behavior, see the [AI guide](../AI-GUIDE.md).

## Development setup

Use Node.js 22.16 or a later 22.x release with npm on the executable search path. Use the Windows x64 distribution for production packages. Install Git LFS before checking out the repository if you want to verify the tracked installer. Network access is needed to fetch dependencies, Electron and build tools.

Run commands from the repository root. In PowerShell, `npm.cmd` works when script execution policy prevents the `npm` wrapper from running.

```sh
npm ci
npm ci --prefix pack
npm run build
npm start
```

The [preview](http://127.0.0.1:4173) serves `dist/index.html` from memory. Stop the server with Ctrl+C, rebuild and restart it after edits. The preview stores data in the current browser profile and origin. AI connections and automatic updates require the desktop app.

The root lockfile covers the React editor, browser tests and bundler. The lockfile under `pack/` pins Electron and the Windows packaging tools. Install from both lockfiles after dependency changes.

## Interface conventions

- Show the result in the interface before explaining it. Prefer a live preview or a highlighted control to a paragraph. Keep a short cue only when the gesture is not obvious.
- Reuse [Sheet](../src/ui.jsx) for modal flows. Keep the header, progress, scroll area, footer and placement consistent from start to finish. Change the content, not the frame. The [Oliva guide](../src/onboarding.jsx) uses `GuideSheet` on both the board and the spaces page.
- Use [ActionButton](../src/oliva.jsx) and `IconButton` with a Portuguese accessible name for familiar actions such as **←** (**Voltar**) and **→** (**Continuar**). Keep consequential choices, errors and recovery actions explicit. Check keyboard focus, 44 px touch targets, both themes and reduced motion.

## Verification

```sh
npm run verify
npm run test:desktop
npm run test:harness
npm run test:updates
npm audit
npm audit --prefix pack
```

- `npm run verify` rebuilds the app and runs the unit, documentation, MCP, Codex setup, plugin, keyboard, browser and extended UI tests. It uses Microsoft Edge by default. To use another Chromium executable, set `CHROMIUM_PATH` to its absolute path. The tests use Playwright Core.
- `npm run test:desktop` launches Electron with a temporary profile. It checks backups, AI review, restart and revocation. It also simulates a storage failure during shutdown and verifies that cancelling the close preserves the pending edit. Electron may download the platform binary on first use. `OLIVA_ELECTRON` selects a development Electron executable. `OLIVA_EXE` selects an installed candidate for the desktop and harness tests.
- `npm run test:harness` requires a local Codex CLI. Set `CODEX_EXE` if it is outside `PATH`. The test uses temporary profiles and local tool calls without sending a prompt to a model. Its report is `dist/mcp-harness.json`.
- `npm run test:updates` inspects the **tracked** installer and tests signature checks, staging and the update UI. It expects an existing UI build. It simulates the installer launch. If the EXE is a Git LFS pointer, run `git lfs pull --include="instalador/Oliva-Setup.exe"` in an authorized checkout.
- Review both audit reports and the output of `npm ls --all --prefix pack`. Upstream packaging dependencies can emit deprecation warnings independently of audit findings. Review the `tar`, `minimatch` and `semver` overrides when updating Electron Builder. Remove an override once its parent accepts a fixed version and the full package test passes.

For targeted reruns, use `npm test`, `npm run test:browser`, `npm run test:extended`, `npm run test:columns`, `npm run test:fluid`, `npm run test:mcp`, `npm run test:codex` or `npm run test:plugin`. Build the UI first. Screenshots go to `dist/test-artifacts/`. Test-only plugin archives are temporary. `npm run build:plugin` writes the standalone plugin, manual kit and their checksums to `pack/release/chatgpt/`.

Use `npm run test:onboarding` to check first launch, keyboard and touch navigation, template previews, backup import and changes from another window. Board tests use `openSampleBoard` from `test/chromium.mjs` to choose **Usar exemplos** in a fresh profile.

## Inspect a local package

Use a dedicated output folder for each unsigned test build. Keep the tracked release intact.

```powershell
npm.cmd run build:desktop -- --prepare-only
npm.cmd run build:desktop -- --unsigned release\preview
```

The first command prints a staging directory containing the application. It works on Linux without a signing key. The second builds a Windows installer and checksum under `pack/release/preview/`. Relative output paths resolve from `pack/`. Supply `NODE_LICENSE` if the Node.js license is outside the folder containing `node.exe`. For an unsigned cross-build on Linux, set `NODE_WIN_EXE` to the full path of a Windows x64 `node.exe` and supply its matching license.

The builder recompiles `src/` independently of the root `dist/`, generates icons from `pack/oliva.svg` and includes the desktop modules and local plugin. The bridge contains Node.js, its license and `mcp.cjs`. The builder extracts the embedded 7-Zip payload, checks the file list in `app.asar` and compares packaged bytes against their sources. This checks package integrity without running Windows Setup.

Normal builds clean up their own staging directory. When no build is active, remove obsolete prepared folders from `pack/.build/` and disposable test output from `dist/`. Review `pack/release/` before deleting anything because it can contain release candidates. Keep `instalador/`, both lockfiles, tests and production icon sources under version control.

## Release checklist

1. Run the verification commands on a clean checkout. Review dependency warnings and compare the intended version against the [latest stable release](https://github.com/viniciussalve/Oliva-App/releases/latest).
2. On Windows x64, install the candidate under a test account. Check first launch, keyboard and screen-reader navigation, high contrast, reduced motion, a long note, attachments, a JSON round trip and reopening after a restart. Test the actual Windows credential flows with disposable clients and revoke them.
3. Test an upgrade from a previous compatible version with a copy of sample data. Confirm the version and contents after restarting. Verify that a modified manifest or installer is rejected. Keep a backup outside the test profile.
4. Publish through **one** of the paths below. Check the release tag, installer, checksum, signed manifest and desktop kit. Test **Atualizações → Verificar agora** on an older compatible installation. An installation already on that version should stay unchanged.

### Signing and trust

The public verification key is in `desktop/release-key.cjs`. The publisher stores the matching private key in `~/.oliva-publisher/release.pem` or the protected `OLIVA_RELEASE_KEY` environment secret. Keep a separate private backup. Never commit or log a private key. `npm run updates:key` checks compatibility on an authorized publisher machine.

The Ed25519 signature covers the Windows x64 update version, SHA-256 and size. This is separate from a Windows Authenticode publisher certificate. Keep the application ID, name and public key stable. A new trust key requires a manual installer migration, as it did in 1.0.29. Existing clients cannot verify a different key automatically.

### Prepare a signed release locally

With the publisher profile on Windows x64, `npm run build:desktop` writes a signed update package to `pack/release/` at the current version. It does not publish anything. For an intentional new version, use `npm run release:prepare` to increment the patch or pass an explicit higher `X.Y.Z` after `--`. This updates both `pack/package.json` and `pack/package-lock.json` and writes the three tracked artifacts.

- `instalador/Oliva-Setup.exe` is stored through Git LFS.
- `instalador/Oliva-Setup.exe.sha256` must match the same executable.
- `instalador/Oliva-update.json` is the signed update manifest.

Run `npm run test:updates` again. Submit all five files together. A change to the manifest on `main` triggers [Atualização assinada do Oliva](../.github/workflows/updates.yml). That push path uses the existing signature. Verify the published assets after completion.

### Build and sign in GitHub Actions

The manually dispatched [Publicar release automática do Oliva](../.github/workflows/release.yml) workflow runs on Windows from `main`. It requires the matching `OLIVA_RELEASE_KEY` in the `oliva-release` environment. Limit publishing access to trusted reviewers and the protected branch. Only store the key there with the publisher's approval.

Leave the version blank to increment the higher of the latest published and checked-in versions, or supply an eligible version. The workflow checks the package before signing. It changes the version in the runner's checkout only. Reconcile the repository version and tracked assets with the published release before preparing the next local build.

### Recover an interrupted release

Check the current tag and asset digests first. A local publisher can inspect and sign a known installer with `npm run updates:sign`. For a missing manifest, the manual dispatch of [Atualização assinada do Oliva](../.github/workflows/updates.yml) can use the protected key. The publisher checks the current `main` revision, tag, signature, size and hashes. It refuses to replace a different executable or existing manifest for the same release. Investigate mismatches before attempting a new version.

## Documentation policy

Write public and maintenance documentation in English. Quote the exact Brazilian Portuguese controls users need to find. Keep the [README](../README.md), [AI setup](../AI-GUIDE.md) and [manual kit](../plugin/README.txt) current when labels, data formats or release steps change. Use sample data in screenshots. Check links and commands with `npm test` and follow the instructions once from a clean checkout before release.
