#!/usr/bin/env bash
set -euo pipefail

# SentinelX enrollment helper for GitHub Codespaces.
# The enrollment code is entered interactively and is never written to this repository.

if [[ -z "${BASH_VERSION:-}" ]]; then
  echo "Please run this script with bash."
  exit 1
fi

if ! command -v curl >/dev/null 2>&1; then
  echo "curl is required. Install it in the Codespace and try again."
  exit 1
fi

printf "Paste the NEW SentinelX enrollment code (input hidden): "
IFS= read -r -s SENTINELX_ENROLL_CODE
printf "\n"

if [[ -z "$SENTINELX_ENROLL_CODE" ]]; then
  echo "No enrollment code entered. Nothing was installed."
  exit 1
fi

echo "Downloading the official SentinelX installer..."
if curl -fsSL https://get.sentinelx.app | SENTINELX_ENROLL_CODE="$SENTINELX_ENROLL_CODE" bash; then
  unset SENTINELX_ENROLL_CODE
  echo "Installer finished. Verify the host appears in https://mcp.sentinelx.app"
else
  status=$?
  unset SENTINELX_ENROLL_CODE
  echo "SentinelX installer failed (exit code $status)."
  exit "$status"
fi
