# pr-link-band

A mod that shows the related pull request and its ticket as links above the chat box, for example:

```
Related ticket: #264 Memo counts citations it does not link
Related PR (open): #240 fix #264: count and keep only the citations a memo links
```

The PR row shows the pull request of the current branch. When the branch has none, it reads the session transcript: it shows the last pull request the session opened or worked on (the last `pr-link` entry), else the pull request URL that your messages and Claude's replies mention most often. Command output does not count. It refreshes when a session starts and when each turn ends, and stays hidden when there is no pull request.

The desktop app leaves out the PR row for the session's own pull request, because its activity panel already lists it. That is the current branch's pull request, or one the session opened or worked on. If that pull request has no ticket either, the band is hidden. A pull request the conversation only mentions, such as one under review, keeps its row. The panel sometimes lists one of those too, and then it shows in both places.

The ticket row shows the first GitHub issue the pull request closes. When it closes none, it looks for a short reference in the pull request title, then a ticket link in the description (a GitHub issue, Jira Cloud, Linear or Azure DevOps link), then a short reference in the description. A short reference is `owner/repo#12`, `repo#12` (same owner as the pull request) or `#12` (same repository). It is used only when it names a GitHub issue that `gh` can open, not a pull request, and only the first three in the title and the first three in the description are tried. GitHub issues show their title, the others only their key or number. The row is left out when the pull request has no ticket.

It needs the GitHub CLI (`gh`) on the machine, signed in with access to the repository.

## Install

At the prompt of a terminal session:

```
/plugin install pr-link-band --marketplace trungthecelestial/chat-bands
```

From a shell:

```
claude plugin install pr-link-band --marketplace trungthecelestial/chat-bands
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `trungthecelestial/chat-bands`, then Add plugin.

## Options

Each row can be hidden. Set them when you install the plugin or in the config menu; both are on by default.

| Option | Shows |
| --- | --- |
| `showPr` | The related pull request row |
| `showTicket` | The related ticket row |
