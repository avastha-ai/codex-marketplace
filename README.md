# Avastha for Codex

The Avastha marketplace ships a prebuilt Codex plugin for estimating the cost of coding tasks and locking eligible tasks at a fixed price.

## Install

Install Codex CLI and make Node.js 22 or newer available on PATH. Then run:

```sh
codex plugin marketplace add Avastha-AI/codex-marketplace && codex plugin add avastha-codex@avastha
```

The command works in Bash, Zsh, and PowerShell 7. Open a new Codex session after installing. If you use Codex desktop, restart the app so it picks up the marketplace and make sure the app can find Node on PATH. Review the prompt hook when Codex asks you to trust it.

## Update

```sh
codex plugin marketplace upgrade avastha && codex plugin add avastha-codex@avastha
```

See the [plugin documentation](plugins/avastha-codex/README.md) for Avastha account setup, billing, and workspace protection.
