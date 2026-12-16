import { atom, read, update } from 'claude-code'
import type { EngineInterface, PluginOptions, Register } from 'claude-code'

import type { Pr, Ticket } from '../types'

type PrDetails = Omit<Pr, 'isSessionPr'> & { body: string; closingIssuesReferences: { url: string; number: number }[] }

const currentPr = atom({ plugin: 'pr-link-band', key: 'pr' } as const, null)
const currentTicket = atom({ plugin: 'pr-link-band', key: 'ticket' } as const, null)

// The gap replaces a trailing space in the label, which the desktop app drops. Aligning to the top keeps the label level with the first line of a link that wraps.
const ROW = { columnGap: 1, alignItems: 'flex-start' } as const

const FIELDS = 'url,number,title,state,isDraft,body,closingIssuesReferences'
const PR_URL = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/g

// Matches ticket links on GitHub, Jira Cloud, Linear and Azure DevOps, capturing the ticket's number or key.
// A tracker on a custom domain is not recognised.
const TICKET_URL =
  /https:\/\/(?:github\.com\/[\w.-]+\/[\w.-]+\/issues\/(\d+)|[\w-]+\.atlassian\.net\/browse\/([A-Z][A-Z0-9_]*-\d+)|linear\.app\/[\w-]+\/issue\/([A-Za-z][A-Za-z0-9]*-\d+)|(?:dev\.azure\.com\/[\w.%-]+|[\w-]+\.visualstudio\.com)\/[\w.%-]+\/_workitems\/edit\/(\d+))/

// Matches `owner/repo#12`, `repo#12` and `#12`, capturing the owner, repository and number. The lookbehind skips a `#12` at the end of a web address.
const SHORT_REF = /(?<![\w/#&.-])(?:(?:([\w-]+)\/)?([\w.-]+))?#(\d+)\b/g

// Each short reference costs a `gh` call, so a description that lists many numbers does not hold up the row.
const MAX_SHORT_REFS = 3

type Entry = { type?: string; isMeta?: boolean; prUrl?: string; message?: { content?: string | { type: string; text?: string }[] } }

const parseEntry = (line: string): Entry => {
  try {
    return (JSON.parse(line) as Entry | null) ?? {}
  } catch {
    return {}
  }
}

// Returns what the user or Claude wrote in an entry. Command output and text the app adds are left out, since they can name pull requests the conversation is not about.
const chatText = ({ type, isMeta, message }: Entry): string => {
  if ((type !== 'user' && type !== 'assistant') || isMeta) {
    return ''
  }

  const content = message?.content ?? ''

  return typeof content === 'string' ? content : content.map(block => (block.type === 'text' ? (block.text ?? '') : '')).join('\n')
}

// Reads the pull requests a transcript names. `linked` holds those with a `pr-link` entry, which Claude Code adds for each one the session opens or works on, oldest first. `mentioned` is the one the chat names most.
const readTranscript = (transcript: string) => {
  const linked: string[] = []
  const counts = new Map<string, number>()

  for (const line of transcript.split('\n')) {
    // Most lines name no pull request, and parsing a long transcript in full would hold up the row.
    if (!line.includes('/pull/')) {
      continue
    }

    const entry = parseEntry(line)

    if (entry.type === 'pr-link' && entry.prUrl !== undefined) {
      linked.push(entry.prUrl)
    }

    for (const url of chatText(entry).match(PR_URL) ?? []) {
      counts.set(url, (counts.get(url) ?? 0) + 1)
    }
  }

  return { linked, mentioned: [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] }
}

// Finds the pull request to show: the current branch's own PR, else the last one the session opened or worked on, else the one the chat mentions most.
const findPr = async ($: EngineInterface, cwd: string): Promise<(PrDetails & Pick<Pr, 'isSessionPr'>) | null> => {
  const own = await $.process.run(['gh', 'pr', 'view', '--json', FIELDS], { cwd })

  if (own.exitCode === 0) {
    return { ...(JSON.parse(own.stdout) as PrDetails), isSessionPr: true }
  }

  const { transcriptPath } = await $.session.info()

  if (transcriptPath === '') {
    return null
  }

  const { linked, mentioned } = readTranscript(String(await $.fs.read(transcriptPath)))

  for (const url of new Set([linked.at(-1), mentioned])) {
    if (url === undefined) {
      continue
    }

    const named = await $.process.run(['gh', 'pr', 'view', url, '--json', FIELDS], { cwd })

    if (named.exitCode === 0) {
      return { ...(JSON.parse(named.stdout) as PrDetails), isSessionPr: linked.includes(url) }
    }
  }

  return null
}

// Looks up a GitHub issue. `gh issue view` also answers for a pull request's number, so the address it returns says which one it is.
const findIssue = async ($: EngineInterface, cwd: string, url: string): Promise<Ticket | null> => {
  const issue = await $.process.run(['gh', 'issue', 'view', url, '--json', 'title,url,number'], { cwd })

  if (issue.exitCode !== 0) {
    return null
  }

  const found = JSON.parse(issue.stdout) as { title: string; url: string; number: number }

  return found.url.includes('/issues/') ? { url: found.url, label: `#${found.number} ${found.title}`.trim() } : null
}

// Finds the first short reference in the text that is a real issue, since `#12` can also name a pull request or nothing at all.
const findShortRef = async ($: EngineInterface, cwd: string, text: string, prUrl: string): Promise<Ticket | null> => {
  const [, , , prOwner, prRepo] = prUrl.split('/')
  const urls = [...text.matchAll(SHORT_REF)].map(
    ([, owner = prOwner, repo = prRepo, number]) => `https://github.com/${owner}/${repo}/issues/${number}`,
  )

  for (const url of [...new Set(urls)].slice(0, MAX_SHORT_REFS)) {
    const ticket = await findIssue($, cwd, url)

    if (ticket !== null) {
      return ticket
    }
  }

  return null
}

// Finds the PR's ticket: the first issue it closes, else a short reference in its title, else a ticket link or then a short reference in its description.
const findTicket = async ($: EngineInterface, cwd: string, pr: PrDetails): Promise<Ticket | null> => {
  const closing = pr.closingIssuesReferences[0]

  if (closing !== undefined) {
    return (await findIssue($, cwd, closing.url)) ?? { url: closing.url, label: `#${closing.number}` }
  }

  const titled = await findShortRef($, cwd, pr.title, pr.url)

  if (titled !== null) {
    return titled
  }

  const link = pr.body.match(TICKET_URL)

  if (link === null) {
    return findShortRef($, cwd, pr.body, pr.url)
  }

  const [url, issueNumber, jiraKey, linearKey, workItem] = link

  // Only GitHub titles are fetched, since the other trackers would each need their own sign-in.
  if (issueNumber !== undefined) {
    return (await findIssue($, cwd, url)) ?? { url, label: `#${issueNumber}` }
  }

  return { url, label: jiraKey ?? linearKey?.toUpperCase() ?? `#${workItem}` }
}

const refresh = async ($: EngineInterface) => {
  let pr: Pr | null = null
  let ticket: Ticket | null = null

  try {
    const cwd = await $.session.cwd()
    const found = await findPr($, cwd)

    if (found !== null && found.url !== '') {
      const { url, number, title, state, isDraft, isSessionPr } = found

      pr = { url, number, title, state, isDraft, isSessionPr }
      ticket = await findTicket($, cwd, found)
    }
  } catch {
    // A failed lookup leaves out what it could not find, so a ticket error still shows the PR.
  }

  await update($, currentPr, () => pr)
  await update($, currentTicket, () => ticket)
}

// What the options and the surface leave to show: the PR and the ticket, or null when there is nothing.
const visibleParts = (options: PluginOptions, surface: string, pr: Pr | null, ticket: Ticket | null) => {
  if (pr === null) return null
  // The desktop app lists the session's own pull requests in its activity panel, but not always one that is only mentioned, such as a PR under review.
  const showPr = options.showPr !== false && (surface !== 'desktop' || !pr.isSessionPr)
  const shownTicket = options.showTicket !== false ? ticket : null
  if (!showPr && shownTicket === null) return null

  return { pr: showPr ? pr : null, ticket: shownTicket, state: pr.isDraft ? 'draft' : pr.state.toLowerCase() }
}

export const register: Register = (on, options) => {
  // Runs at start and when a turn ends, since the branch can gain a PR and the conversation can name one.
  on('session.start', async ($, e, next) => {
    await refresh($)

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    await refresh($)

    return next(e)
  })

  // The links drawn as one row, for another band to place inside its own (quota-band does when its row has room).
  on('ui.render', { plugin: 'pr-link-band', component: 'links' }, async ($, e, next) => {
    const pr = await read($, currentPr)
    const ticket = await read($, currentTicket)
    const parts = visibleParts(options, e.surface, pr, ticket)
    const { Box, Link, Text } = $.ui.resolve(e)

    if (parts === null) {
      return next(e)
    }

    return (
      <Box columnGap={2} flexShrink={1} overflow="hidden">
        {parts.ticket !== null && (
          <Box {...ROW} flexShrink={0}>
            <Text dimColor>Ticket:</Text>
            <Link href={parts.ticket.url}>{parts.ticket.label}</Link>
          </Box>
        )}
        {parts.pr !== null && (
          <Box {...ROW} flexShrink={1}>
            <Text dimColor>PR ({parts.state}):</Text>
            <Link href={parts.pr.url}>{`#${parts.pr.number} ${parts.pr.title}`}</Link>
          </Box>
        )}
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const pr = await read($, currentPr)
    const ticket = await read($, currentTicket)
    const parts = visibleParts(options, e.surface, pr, ticket)

    if (e.props.hasSurvey || parts === null) {
      return next(e)
    }

    const { Box, Link, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column" paddingLeft={2}>
        {parts.ticket !== null && (
          <Box {...ROW}>
            <Box flexShrink={0}>
              <Text dimColor>Related ticket:</Text>
            </Box>
            <Link href={parts.ticket.url}>{parts.ticket.label}</Link>
          </Box>
        )}
        {parts.pr !== null && (
          <Box {...ROW}>
            <Box flexShrink={0}>
              <Text dimColor>Related PR ({parts.state}):</Text>
            </Box>
            <Link href={parts.pr.url}>{`#${parts.pr.number} ${parts.pr.title}`}</Link>
          </Box>
        )}
      </Box>
    )
  })
}
