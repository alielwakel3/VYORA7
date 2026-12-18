# NVIDIA Agent Skills trial for VYORA7

## Status

This branch is an isolated preparation area based on `native-android`.
No NVIDIA skill has been installed yet. Installing skills requires running the official Skills CLI in a Gemini CLI environment; GitHub file access alone cannot run terminal commands.

## Project scope

- Work on the native Android app in this repository, not the separate Vite web branch.
- The app is a local music player. Preserve local-device playback and privacy.
- Prefer the existing Expo / React Native architecture and inspect the current code before proposing changes.
- Do not upload users' music files or metadata to a remote service unless the owner explicitly approves that design.

## Safe setup on a computer or Codespaces terminal

First verify that Node.js, npm, and Gemini CLI are available:

```bash
node --version
npm --version
gemini --version
```

Check the official NVIDIA skills catalog without installing anything:

```bash
npx skills add nvidia/skills --list
```

When ready to install, use the official command for Gemini CLI:

```bash
npx skills add nvidia/skills --agent gemini-cli
```

Review the CLI output and installed skill list afterward. Do not assume a skill is active merely because this guide exists.

## Mobile-only limitation

The setup and Android build are not reliably executable from an Android phone alone. Use a Codespaces terminal or another supported computer environment. Do not paste access tokens, passwords, signing keys, or service-role keys into chat or repository files.

## Trial acceptance checks

1. Confirm the Gemini CLI version and the Skills CLI requirements shown by the current official catalog.
2. List the NVIDIA skills and select one relevant to agentic automation.
3. Install only the selected skill(s) for Gemini CLI.
4. Ask Gemini to summarize the selected skill's instructions before allowing it to edit the app.
5. Keep all trial changes on `nvidia-agent-skills`; do not merge or deploy without a separate approval.
6. Review the diff and run the project's available checks before considering any code change.

## Important

This is documentation and a safety boundary, not an installed NVIDIA skill, an automated agent, or proof that Gemini CLI is connected.
