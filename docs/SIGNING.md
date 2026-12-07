# Code signing

Unsigned builds work, but Windows SmartScreen warns on first run ("Windows protected your PC"). A signed build removes most of that warning, and lets the auto-updater check that an update came from the same publisher.

The release workflow is already set up for it. Signing switches on as soon as the certificate secrets exist; until then, releases are built unsigned.

## What you need to do

1. Get a code-signing certificate. Options, cheapest first:
   - **SignPath Foundation**: free for open-source projects. Apply at signpath.org. They sign in their own pipeline (a GitHub Action sends them the built exe), so their setup replaces step 2. Follow their GitHub Actions guide and add the signing step after "Build installer and portable .exe" in `.github/workflows/release.yml`.
   - **Azure Trusted Signing**: a low monthly fee and needs a verified identity. electron-builder supports it via `win.azureSignOptions` (`win.sign` with `type: "azure"` from electron-builder 27). It reads `AZURE_TENANT_ID`, `AZURE_CLIENT_ID` and `AZURE_CLIENT_SECRET` from the environment.
   - **A standard OV certificate** (.pfx) from a certificate authority. Since 2023 these come on a hardware token or a cloud HSM, which makes CI signing harder. Prefer one of the two above.
2. For a .pfx certificate, add two repository secrets (GitHub → Settings → Secrets and variables → Actions):
   - `WIN_CSC_LINK`: the .pfx file, base64-encoded (`[Convert]::ToBase64String([IO.File]::ReadAllBytes("cert.pfx"))` in PowerShell).
   - `WIN_CSC_KEY_PASSWORD`: its password.
3. Push a version tag. The release log shows `signing with signtool.exe` for each exe. Check the result on Windows with `Get-AuthenticodeSignature .\ExileXP-<version>-setup.exe` (Status: Valid).

Never commit the certificate or its password.

## Auto-update and signing

- The installer build (`ExileXP-<version>-setup.exe`) updates itself from GitHub Releases. It reads `latest.yml`, and the release workflow uploads that file with the installer and its `.blockmap`.
- Once releases are signed, electron-updater accepts only updates signed by the same publisher. Keep using the same certificate, or the installed copies stop updating.
- The portable exe can't replace itself. It checks the latest release on startup and shows a download link.
