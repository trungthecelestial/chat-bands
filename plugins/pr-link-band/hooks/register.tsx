import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Pr, Ticket } from '../types'

type PrDetails = Pr & { body: string; closingIssuesReferences: { url: string; number: number }[] }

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

// Finds the pull request to show: the current branch's own PR, else the one the conversation mentions most.
const findPr = async ($: EngineInterface, cwd: string): Promise<PrDetails | null> => {
  const own = await $.process.run(['gh', 'pr', 'view', '--json', FIELDS], { cwd })

  if (own.exitCode === 0) {
    return JSON.parse(own.stdout) as PrDetails
  }

  const { transcriptPath } = await $.session.info()
  const text = transcriptPath === '' ? '' : String(await $.fs.read(transcriptPath))
  const counts = new Map<string, number>()

  for (const url of text.match(PR_URL) ?? []) {
    counts.set(url, (counts.get(url) ?? 0) + 1)
  }

  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]

  if (best === undefined) {
    return null
  }

  const named = await $.process.run(['gh', 'pr', 'view', best[0], '--json', FIELDS], { cwd })

  return named.exitCode === 0 ? (JSON.parse(named.stdout) as PrDetails) : null
}

// Finds the PR's ticket: the first issue it closes, else the first ticket link in its description.
const findTicket = async ($: EngineInterface, cwd: string, pr: PrDetails): Promise<Ticket | null> => {
  const url = pr.closingIssuesReferences[0]?.url ?? pr.body.match(TICKET_URL)?.[0]
  const match = url?.match(TICKET_URL)

  if (url === undefined) {
    return null
  }

  const issueNumber = pr.closingIssuesReferences[0]?.number ?? match?.[1]

  if (issueNumber === undefined) {
    const key = match?.[2] ?? match?.[3]?.toUpperCase()

    return { url, label: key ?? `#${match?.[4]}` }
  }

  // Only GitHub titles are fetched, since the other trackers would each need their own sign-in.
  const issue = await $.process.run(['gh', 'issue', 'view', url, '--json', 'title'], { cwd })
  const title = issue.exitCode === 0 ? (JSON.parse(issue.stdout) as { title: string }).title : ''

  return { url, label: `#${issueNumber} ${title}`.trim() }
}

const refresh = async ($: EngineInterface) => {
  let pr: Pr | null = null
  let ticket: Ticket | null = null

  try {
    const cwd = await $.session.cwd()
    const found = await findPr($, cwd)

    if (found !== null && found.url !== '') {
      const { url, number, title, state, isDraft } = found

      pr = { url, number, title, state, isDraft }
      ticket = await findTicket($, cwd, found)
    }
  } catch {
    // A failed lookup leaves out what it could not find, so a ticket error still shows the PR.
  }

  await update($, currentPr, () => pr)
  await update($, currentTicket, () => ticket)
}

export const register: Register = on => {
  // Runs at start and when a turn ends, since the branch can gain a PR and the conversation can name one.
  on('session.start', async ($, e, next) => {
    await refresh($)

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    await refresh($)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const pr = await read($, currentPr)
    const ticket = await read($, currentTicket)

    if (e.props.hasSurvey || pr === null) {
      return next(e)
    }

    const { Box, Link, Text } = $.ui.resolve(e)
    const state = pr.isDraft ? 'draft' : pr.state.toLowerCase()

    return (
      <Box flexDirection="column" paddingLeft={2}>
        {ticket !== null && (
          <Box {...ROW}>
            <Box flexShrink={0}>
              <Text dimColor>Related ticket:</Text>
            </Box>
            <Link href={ticket.url}>{ticket.label}</Link>
          </Box>
        )}
        <Box {...ROW}>
          <Box flexShrink={0}>
            <Text dimColor>Related PR ({state}):</Text>
          </Box>
          <Link href={pr.url}>{`#${pr.number} ${pr.title}`}</Link>
        </Box>
      </Box>
    )
  })
}
