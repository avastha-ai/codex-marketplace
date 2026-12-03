# Avastha for Codex

Avastha estimates the cost of Codex tasks. Eligible beta users can lock a fixed price with their Avastha balance.

## Connect your account

Ask Codex to **connect my Avastha account**. Open the link it provides, match the verification code, and approve in your browser. The approval expires after five minutes. Return to Codex and ask it to confirm the connection. If you do not have beta access, [request an invitation](https://avastha.dev/beta).

A manually configured Avastha key continues to work. If you want to move an existing account to browser linking, remove the old configuration and delete the old key from Avastha first. Deleting a key stops it from working in any other client that uses it.

## Quotes and Lock

On current Codex billing, supported subscriptions show estimates as a share of included usage. Own API billing and paid add-on credits show USD estimates. To lock a fixed price, switch to Avastha billing and request a fresh quote. Approving a Lock charges your Avastha balance, and the task runs locally in a separate Codex process.

## Your data

To price a task, Avastha receives your request and, when the task continues your current chat, the conversation so far (with keys and passwords masked). For a project in git, it also receives the names and sizes of the project's files, its package files (such as `package.json` or `requirements.txt`), its recent commit history, which files contain key words from your request, and the line counts of files you mention. No other files are uploaded. See our [Privacy Policy](https://beta.avastha.dev/app/privacy).
