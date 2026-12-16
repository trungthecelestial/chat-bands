# quota-band

A mod for Claude Code that shows a compact band above the chat box with your 5-hour and 7-day usage limits (colored bars, percent used, time to reset), plus the tokens and estimated cost of the current thread.

Limits appear only on a subscription plan. The cost is an estimate at list prices, not your bill.

## Install

At the prompt of a terminal session:

```
/plugin install quota-band --marketplace trungthecelestial/chat-bands
```

From a shell:

```
claude plugin install quota-band --marketplace trungthecelestial/chat-bands
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `trungthecelestial/chat-bands`, then Add plugin.

## Options

Each part of the band can be hidden. Set them when you install the plugin or in the config menu; all are on by default.

| Option | Shows |
| --- | --- |
| `showFiveHour` | The 5-hour limit bar |
| `showSevenDay` | The 7-day limit bar |
| `showTokens` | The token count of the current thread |
| `showCost` | The estimated cost of the current thread |

## With pr-link-band

When the band lacks a part (a hidden option, no subscription limits, no tokens yet), it has room to spare. If [pr-link-band](../pr-link-band/README.md) is installed, the pull request and ticket links join this row and pr-link-band's own row is left out. While the band shows every part, the links keep their own row.
