---
status: proposed
---

# How the Contributor's agent is isolated is still open

The Contributor's client is a CLI, and it delivers a Submission only after the Contributor approves it. Where the agent runs while it works on a stranger's repository is not decided: we parked it on 2026-12-11 to build the site and the Action first, since only the CLI step that runs the agent depends on it.

## Considered Options

- **Cloud session** (`claude --cloud`): the code never reaches the Contributor's machine and a test session saw none of the account's connectors. It could not push: without the Claude GitHub App on the fork the session works on an uploaded copy with no remote. Untested with the App installed. Ties execution to Claude Code.
- **Local container with the agent inside**: Claude keeps all its tools, but the subscription credential sits in the container. Anthropic's docs say a container does not stop a malicious project from taking it and recommend trusted repositories only.
- **Claude Code's built-in sandbox**: rejected. Anthropic's docs say it is not a security boundary against a malicious repository, and it covers commands only, not file reads and edits.
- **Container with the credential behind a proxy**: rejected. Anthropic's terms bar third-party tools from intermediating subscription credentials; it would be allowed only with an API key.
- **Custom MCP tools that act inside a container**: rejected. It replaces Claude's own tools with worse copies.

## Consequences

Whatever is chosen must also neutralise hooks and MCP servers defined inside the Project's repository: in headless mode Claude Code runs them even in a folder that was never trusted.
