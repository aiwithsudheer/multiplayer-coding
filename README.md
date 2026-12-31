# Relay

A shared, single-project coding workspace for the Launchpad landing page. Edit three text artifacts, discuss changes, assign work and review saved drafts. All state lives under this project. Node 24 is the only runtime required. There is no install or build step.

## Run in PowerShell

From the project root, run these commands.

```powershell
node --test
$env:RELAY_PROVIDER = 'demo'
node server.js
```

Open [Maya](http://127.0.0.1:3000/?as=Maya) and [Leo](http://127.0.0.1:3000/?as=Leo) in two tabs or browsers on this computer. Stop with Ctrl+C. The default port is 3000, configurable via PORT. Run only one server per project directory. A missing RELAY_PROVIDER also selects **Deterministic demo**. Check the label under the chat box before sending.

## Two-client walkthrough

Start with a fresh workspace in demo mode. The first three chat messages and three tasks are sample content. Allow a couple of seconds for refresh.

1. In Maya’s Board, create a task for Leo. In Leo’s Board, change its status. Check the update in Maya. Customize renames the three shared columns. Hiding completed tasks applies to the current tab.
2. Send `Can we improve the title?` from Maya. Relay asks for clarification. No draft is created. Click **Try a headline change** and send the suggested replacement. Check that both tabs receive the message and a new task appears with Relay as owner.
3. In Leo’s chat, open **Review change**. Compare the removed and added lines and expand **Full files**. The current main still says “Build together.” Merge the proposal. Maya’s preview should say “Ship together.” and History should show v2. The agent task moves to Done. Declining a proposal instead returns the task to the first column, unassigned.
4. On both clients open Editor and change the title in hero.js to two different values. **Save draft** on each before merging either. On Maya’s Review page choose Maya and merge. On Leo’s Review page select Leo, refreshing an outdated review if prompted. Both changed the same file, so the merge is blocked. Compare base, main and draft, click **Use draft**, edit the resolution if desired and merge. Choosing **Keep main** for every change leaves nothing to merge, so discard that draft instead.
5. Check the latest version in both tabs. Repeat with one edit in theme.css and another in README.md to see independent files merge without a conflict. Stop and restart the server to verify saved drafts, versions, chat and board persist.

## Agent behavior

Every new human chat message is considered automatically. In demo mode a rule matches phrases such as `Let's replace "Build together." with "Ship together."`. The match is case-sensitive for the quoted text and must occur exactly once on main. Some ambiguous requests prompt a question. Other chatter is ignored. Demo mode has no model and does not understand conversational nuance or negation.

For inference, the model can suggest one literal substitution in one existing file, request clarification, or skip. The server checks the filename, uniqueness, size and actual change. Each side of the replacement is limited to 200 characters. A valid change creates a separate saved snapshot and task against the main version at message time. A human must merge it. The agent cannot run commands, write arbitrary paths, execute code, or approve its own changes. Treat all proposals as untrusted. Model errors and interrupted calls do not produce edits or automatic retries.

### Local inference

With an already running Ollama service on 127.0.0.1 port 11434 and an installed local model, start the app in a new PowerShell session.

```powershell
$env:RELAY_PROVIDER = 'ollama'
$env:RELAY_MODEL = 'qwen2.5:7b'
node server.js
```

This model was available here. A live local smoke test produced a draft from a natural-language headline request. For LM Studio use provider `lmstudio` and a loaded local model ID listed by its local server on port 1234. Both adapters check the model list at startup and require unauthenticated loopback access. Use a genuinely local model with JSON instruction following and enough context for the files. The app does not start model services or download weights. If the configured service or model is missing, startup fails. Select demo explicitly to continue without inference.

### Optional remote inference

**Live requests can incur charges.** Only enable this for a trusted workspace where everyone agrees to share the data. Anyone who can reach this local server can submit chat requests. There is no spending cap or rate limiter. The UI label changes to **Remote AI · sends chat + main**.

Supply all four variables to the Node server process through your own environment or secret manager, then run `node server.js`. No dotenv loading or browser configuration is supported. Never paste keys into files, source, shell history, chat or artifacts.

| Variable | Required value |
| --- | --- |
| RELAY_PROVIDER | `openai` to opt in |
| RELAY_ENDPOINT | Full trusted HTTPS Chat Completions URL including the path, usually ending in `/v1/chat/completions`. No user information, query parameters or fragments. |
| RELAY_MODEL | Provider’s model ID |
| RELAY_API_KEY | Server-side bearer key injected privately at launch |

Every new human chat message in this mode triggers a non-streaming POST, even casual conversation. The request includes the model ID, task instructions, current message, up to six previous chat entries with author names (including system-generated chat entries), and the complete contents and filenames of the three main artifacts. Prior chat and main content created in demo mode can therefore be sent later. Draft snapshots, board records and version history are excluded unless their content appears in the messages or main files. Local adapters use the same prompt data.

The key is used only for the Authorization header. The server rejects redirects, uses a 60-second inference timeout and suppresses provider error bodies. The provider must return Chat Completions choices with JSON text in the first message. Only validated edit fields can become a proposal. Clarifications use app-written text. No credentials are needed for tests. The remote adapter and LM Studio were tested with mock transports only. Live authentication, billing, model compatibility, retention and network behavior remain unverified. Check the provider’s terms before enabling. Restart in demo mode to disable remote calls.

## Scope and limitations

- Single Node process, loopback only. All users can see saved drafts. Identity is a selector with no authentication. Personal merges check the selected name, which anyone can switch. Use only on a trusted machine.
- The app polls full state about every 1.2 seconds. Presence estimates recent activity by identity. No simultaneous cursor editing, offline queue, or background job runner. Concurrent model replies may arrive out of order.
- One saved draft per human. Save before switching files. Unsaved edits stay in the tab. Concurrent saves to the same draft can be rejected. Copy unsaved text before reloading and reapplying it. History stores merged snapshots, not each intermediate save.
- Conservative three-way comparison at file granularity. Conflicting files require manual selection or editing even when different lines changed. The diff shows one changed span per file. No Git integration, build, syntax checking or test execution of edited content.
- Preview reads double-quoted hero fields and six-digit CSS hex values from the sample template. It never runs the edited JavaScript or injects arbitrary CSS. Long copy can overflow. Each artifact is limited to 30,000 characters.
- Plaintext JSON in `.relay/state.json` is replaced on each write. No encryption, automatic backup, pruning or scaling. Stop the server and move that file to a backup within this folder to start fresh.
- Run `node --test` for two-client HTTP, persistence, merge, agent, provider isolation and mock transport tests. Tests use temporary directories within this project and ephemeral loopback ports. The browser walkthrough is manual.
