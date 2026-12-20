# Company Board

[العربية](README.ar.md) · [Connect a project or agent](docs/agents.md) · [Voice setup](docs/voice.md)

Company Board runs on your computer. Give each project its own team, assign work to a specific person and review the evidence before marking it done. A live 3D room and a task list show the same saved work. Changes from another tab or a local tool appear without a refresh.

![A sample photo exhibition with its six team members, task progress, chat and an open decision](docs/studio.png)

## Run it

Use [Node.js](https://nodejs.org/) 22.18 or newer. [Download and extract the source](https://github.com/walduae101/company-board/archive/refs/heads/main.zip) or clone it.

```sh
git clone https://github.com/walduae101/company-board.git
cd company-board
node server.mjs
```

Open [127.0.0.1:4848](http://127.0.0.1:4848/). The first run opens a sample photo exhibition. No install, build step or API key is needed. Stop with Ctrl+C in the server terminal.

1. Open the project name and create a blank project, or use the operations, research or events template. Set the goal and company name.
2. Choose **Team** to edit roles, names, colors, hats and voices. Add a task and select one person to own it. The room resizes with the team. If names would be cut off or confused, desks display seat numbers that match the Team list. A list is available if WebGL cannot start.
3. Open **Chat** and ask about a task by its full title. Turn a message into a task when it needs follow-up. In **Decisions**, record alternatives, a recommendation and the owner's answer.
4. Attach evidence when submitting work for review. The owner checks it and decides whether to approve it. Only approved tasks count toward completion.

The manager's built-in answers use the saved tasks and decisions. The board does not execute assignments automatically. Use the [local CLI](docs/agents.md) to bring in actual reports from people, scripts or coding assistants. The sample data stays in its own project.

## Start with your own configuration

Run one of these commands in place of the default start command. Each example uses a separate local folder.

```sh
node server.mjs --data .local/office --config examples/blank.json
node server.mjs --data .local/arabic --config examples/arabic.json
node server.mjs --data .local/lab --port 4850 --template research --locale en
```

Copy an example to `config.local.json` to choose the initial company, project name, language and template. These settings seed an empty directory once. Use the interface to change an existing board. Changing language affects the interface and future messages. Existing entries keep their original wording.

| Option | Meaning |
| --- | --- |
| `--data` / `COMPANY_BOARD_HOME` | Local data folder. Defaults to `.company-board` in your home directory. |
| `--port` / `COMPANY_BOARD_PORT` | Loopback port. Defaults to `4848`. Give simultaneous instances separate ports and data folders. |
| `--template` | `blank`, `studio` (sample), `operations`, `research` or `events`. |
| `--locale` | `en` or `ar`. Arabic uses a right-to-left layout. |
| `--config` | UTF-8 JSON file like [this example](examples/blank.json). Keep credentials out of it. |

## Audio

Open the music player to play the 20 bundled tracks locally. Music and speech are separate controls. Voice starts muted. Local browser voices depend on the device. [Optional Gemini Live dictation and readouts](docs/voice.md) need your own server-side key and may incur charges. Holding the mic sends audio to Google in a Gemini mode. Releasing it stops capture and submits the transcript to chat or fills in a decision answer. Readouts can send team messages, including task details and evidence, to Google.

## Storage and recovery

This server listens only on `127.0.0.1`. Use it on a trusted machine. Local clients can see and change all projects in that instance. Member names and roles describe the workflow. They are not authenticated identities. Do not expose the port through a tunnel or a public proxy. Keep sensitive material out of chat, evidence and screenshots.

- Save private data outside the source tree. Each change updates `state.json` and keeps the previous revision in `previous.json`. Back up the whole data folder while the server is stopped. The files are plain JSON.
- If startup reports a locked folder, check the PID in `board.lock`. Stop the matching server normally. After a crash, verify that no process is using that folder, make a backup, then move the stale lock outside it. Never move a live lock.
- To recover a previous revision, stop the server, back up the folder and **copy** `previous.json` to `state.json` in a separate recovery folder. Start with `--data` pointing there and inspect it before replacing anything.
- Each board supports up to 64 projects. Each project has up to 30 active members including the manager, 2,000 tasks, 1,000 decisions and 10,000 messages. The saved state has a combined 16 MiB limit. Use a new data directory for a new archive period.

## Verify a checkout

```sh
npm run check
npm test
```

The first command checks the music, credits, assets, documentation and starter configurations. The tests use temporary data and simulated voice services. They do not contact Google or use a microphone.

## Reuse

The [MIT license](LICENSE) covers the original code and documentation. Three.js retains [its own notice](public/vendor/three.LICENSE.txt). You can include the [soundtrack](public/music/LICENSE.md) in copies and modifications of the board with attribution. You cannot sell the recordings separately or redistribute them as a standalone collection. See [credits](NOTICE.md) and [asset sources](ASSET_SOURCES.json).
