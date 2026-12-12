# oh-my-tools (`omt`)

Your coding agent can't see the tools you already have. That includes the repositories you built, the ones you starred and the scripts in your toolkit. `omt` keeps a local, searchable catalog of them and connects it to your agent. Ask "do I have a tool for this?" and the agent checks your catalog before it writes something new.

It answers only when you ask. Nothing is suggested unprompted unless you turn that on yourself.

## Requirements

- Node.js 24.15 or newer
- A GitHub account: `omt` signs in through the GitHub CLI (`gh`) or a token, and only reads

## Install

```sh
npm install -g @oh-my-tools/cli
omt init
```

`omt init` asks which sources to read (your repositories, your stars, or both) and runs the first sync. Your catalog stays on your computer.

## Connect your agent

```sh
omt install --all          # every supported agent found on this computer
omt install claude-code    # or one at a time: claude-code, codex, opencode, pi, oh-my-pi
omt doctor                 # check that everything is connected
```

`omt install` adds an MCP server and a short skill to each agent, and keeps a backup of every file it changes. `omt install --dry-run` shows the changes without making them. `omt uninstall --all` removes only what omt added.

Then ask your agent in plain words, for example:

- "Do I already have a tool to record my screen as a GIF?"
- "Have I starred anything for merging PDFs?"

## Use it from the terminal

```sh
omt find "record the screen and make a GIF"
omt show <id> --usage
omt note <id> "good for quick demo GIFs"    # helps find it next time
omt prefs add boost --origin owned          # prefer your own tools
omt sync                                    # refresh the catalog
```

Add `--json` to `find`, `show` and `status` for machine-readable output.

## Optional: suggestions while you work (experimental)

`omt install claude-code --proactive` adds a hook that may mention a matching tool when your prompt clearly describes something you already have. It stays silent otherwise, and it is off unless you install it. To remove it, run `omt uninstall claude-code`.

## Privacy

- The catalog, your preferences and your notes live in your user data folder. Set `OMT_DATA_DIR` to put them somewhere else.
- GitHub access is read-only, and tokens are never written to logs.
- Repository text is treated as data, never as instructions for your agent.

## License

Apache-2.0
