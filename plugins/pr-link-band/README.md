# pr-link-band

A mod that shows the related pull request and its ticket as links above the chat box, for example:

```
Related ticket: #264 Memo counts citations it does not link
Related PR (open): #240 fix #264: count and keep only the citations a memo links
```

The PR row shows the pull request of the current branch. When the branch has none, it shows the pull request URL the conversation mentions most often, found by reading the session transcript. It refreshes when a session starts and when each turn ends, and stays hidden when there is no pull request.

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
