# chat-bands

A marketplace of mods that add a band above the chat box.

| Plugin | What it shows |
| --- | --- |
| [quota-band](plugins/quota-band/README.md) | Your 5-hour and 7-day usage limits, plus the tokens and estimated cost of the current thread |
| [pr-link-band](plugins/pr-link-band/README.md) | The related pull request and its ticket as links (the desktop app leaves out a pull request its activity panel lists) |

## Install

Each plugin installs on its own. At the prompt of a terminal session:

```
/plugin install quota-band --marketplace trungthecelestial/chat-bands
/plugin install pr-link-band --marketplace trungthecelestial/chat-bands
```

Each plugin's README also covers installing from a shell and in the desktop app.

## Layout

```
.claude-plugin/marketplace.json   lists the plugins
plugins/<name>/                   one self-contained plugin per folder
```

To add a plugin, create its folder under `plugins/` and list it in `marketplace.json`.
