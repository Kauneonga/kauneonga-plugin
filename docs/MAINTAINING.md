# Maintaining this plugin

One package serves Claude, ChatGPT and other agents, using the client connector:
`https://mcp.kauneonga.com/api/v2/mcp`.

## Layout

| Path | Purpose |
|---|---|
| `plugins/kauneonga/` | The Claude plugin: the folder submitted to the Claude directory |
| `plugins/kauneonga/.claude-plugin/plugin.json` | Claude plugin identity and metadata |
| `.claude-plugin/marketplace.json` | Claude marketplace listing this plugin, so people can install it from this repository |
| `plugins/kauneonga/.mcp.json` | Claude connector configuration |
| `plugin.json` | Portable Agent Plugins manifest, including the ChatGPT listing |
| `mcp.json` | Portable connector configuration with the sign-in declaration |
| `plugins/kauneonga/skills/` | One shared source of skills for every app |
| `plugins/kauneonga/.claude-plugin/icon.png` | Claude directory icon and ChatGPT listing logo (the build ships it as `assets/logo.png`): the 512 px icon the connector already serves |
| `scripts/build_chatgpt_package.py` | Builds the ChatGPT upload ZIP |
| `docs/TEST-CASES.md` | Review test cases |
| `tests/` | Offline structure and safety checks |

## Rules

- Skills name only tools the client connector serves. When a tool is renamed or removed,
  update every skill that mentions it.
- The connector enforces access. Skills confirm changes, call out cost, live-call and
  can't-be-undone effects, and never work around a refusal.
- Public-facing material never names internal systems, vendors or restricted internal roles.
- Keep the version the same in `plugins/kauneonga/.claude-plugin/plugin.json`,
  `.claude-plugin/marketplace.json` and `plugin.json`, and the connector the same in
  `plugins/kauneonga/.mcp.json` and `mcp.json`.
- The Claude directory scans only `plugins/kauneonga/`. From an organization that isn't
  Verified it accepts Markdown, JSON, images and the license there, and refuses a version
  where a file names an image. The one exception is the `icon` field in
  `plugins/kauneonga/.claude-plugin/plugin.json`, which the directory reads for the
  listing logo. Keep scripts, tests and AGENTS.md outside that folder.
- Never commit keys, reviewer credentials or real client data.

## Checks

```bash
python3 tests/test_package.py
claude plugin validate --strict .
claude plugin validate --strict plugins/kauneonga
```

The offline checks also build the ChatGPT ZIP. Build it on its own with
`python3 scripts/build_chatgpt_package.py` (written to `dist/`), and submit it with the
**With MCP** flow.

OpenAI lists patient information as restricted data. The build adds a general
business scope to every workflow skill except setup, and the ChatGPT listing text
says the plugin doesn't support healthcare workflows. The review test cases
(five positive, three negative) live in `plugin.json` under
`extensions."com.openai".review`, and the offline checks look for them.

## Before listing in a directory

- Claude directory: submit the repository with the path `plugins/kauneonga`.
- A live sign-in test with a real client portal login.
- A reviewer client portal login on a demo account with sample data and no two-factor
  sign-in.
- ChatGPT: a demo video, and the domain-check token served at
  `https://mcp.kauneonga.com/.well-known/openai-apps-challenge` (already served).

## MCP Registry

`server.json` is the connector's entry in the official MCP Registry
(`com.kauneonga/user-portal`). When the connector address, title or
description changes, raise its `version`, merge to `main`, then run **Publish
Kauneonga to the MCP Registry** from the Actions tab.

The workflow signs in with the kauneonga.com domain key: the `v=MCPv1` TXT
record on kauneonga.com holds the public key, and the repository secret
`MCP_REGISTRY_PRIVATE_KEY` holds the private key as hex. Never commit the key.
If it is lost, generate a new pair, replace the TXT record, and update the
secret.

The entry was first published on December 16, 2026 as
`io.github.Kauneonga/user-portal`, before the domain key was available. Retire
it, or any other old `io.github.Kauneonga` entry, with **Retire an old MCP
Registry entry** from the Actions tab. That workflow signs in with GitHub's own
identity token, which is what published the old entry; a personal
`mcp-publisher login github` gets a 403 for org entries.

## Releasing

1. Raise the version in all three manifests: `plugins/kauneonga/.claude-plugin/plugin.json`,
   `.claude-plugin/marketplace.json` and `plugin.json`. **Validate client plugin package**
   fails a pull request when they disagree (`scripts/check_release.py`). Raise
   `server.json`'s own `version` only when the registry entry changes.
2. Merge to `main`. The Claude directory picks up `main` on its own.
3. Tag the merge commit `v<version>` (for example `v1.3.5`) and push the tag. The
   **Release** workflow checks that the tag matches, builds the ChatGPT upload ZIP,
   attaches it to a draft GitHub release, and checks `server.json` against the MCP
   Registry without publishing. Pull requests that change the package run the same
   workflow and keep the ZIP as a downloadable artifact.
4. Upload the ZIP by hand in the ChatGPT developer portal (**With MCP**).
5. If the release workflow says the `server.json` version isn't in the registry yet,
   run **Publish Kauneonga to the MCP Registry**. It waits for a reviewer
   on the `mcp-registry` environment before it signs in and publishes.
