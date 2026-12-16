import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'pr-link-band', component: 'AbovePrompt', props: { hasSurvey: false } } as const
const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const ISSUE = 'https://github.com/o/r/issues/7'

const PR = {
  url: 'https://github.com/o/r/pull/9',
  number: 9,
  title: 'Add a band',
  state: 'OPEN',
  isDraft: false,
  body: '',
  closingIssuesReferences: [] as { url: string; number: number }[],
}

const CASES = [
  { name: 'a closed issue', pr: { closingIssuesReferences: [{ url: ISSUE, number: 7 }] }, url: ISSUE, label: '#7 Show tickets' },
  { name: 'a GitHub issue link', pr: { body: `See ${ISSUE}.` }, url: ISSUE, label: '#7 Show tickets' },
  { name: 'a failed issue lookup', pr: { body: ISSUE }, issueExit: 1, url: ISSUE, label: '#7' },
  { name: 'a Jira link', pr: { body: '[T](https://acme.atlassian.net/browse/AB-12)' }, url: 'https://acme.atlassian.net/browse/AB-12', label: 'AB-12' },
  { name: 'a Linear link', pr: { body: 'https://linear.app/acme/issue/eng-3/some-slug' }, url: 'https://linear.app/acme/issue/eng-3', label: 'ENG-3' },
  { name: 'an Azure DevOps link', pr: { body: 'https://dev.azure.com/acme/My%20App/_workitems/edit/604' }, url: 'https://dev.azure.com/acme/My%20App/_workitems/edit/604', label: '#604' },
  { name: 'a repo#number title', pr: { title: 'feat: other#7 - add', body: 'https://github.com/o/r/issues/8' }, url: 'https://github.com/o/other/issues/7', label: '#7 Show tickets' },
  { name: 'an owner/repo#number description', pr: { body: 'Part of acme/app#7 (phase 1).' }, url: 'https://github.com/acme/app/issues/7', label: '#7 Show tickets' },
  { name: 'a bare #number title', pr: { title: 'fix #7: add' }, url: ISSUE, label: '#7 Show tickets' },
  { name: 'a pull request number before an issue', pr: { body: 'Follows #50, part of #7' }, url: ISSUE, label: '#7 Show tickets' },
  { name: 'a missing title reference and a link', pr: { title: 'fix #404: add', body: ISSUE }, url: ISSUE, label: '#7 Show tickets' },
  { name: 'only a missing reference', pr: { title: 'fix #404: add' }, url: null, label: null },
  { name: 'a number inside a web address', pr: { body: 'https://example.com/page#7 and https://example.com/a/#7' }, url: null, label: null },
  { name: 'an issue past the first three references', pr: { body: '#50 #51 #52 #7' }, url: null, label: null },
  { name: 'no ticket', pr: { body: 'Fixes a typo' }, url: null, label: null },
]

for (const c of CASES) {
  test(`the band shows the PR with ${c.name}`, async ($, on) => {
    on('session.cwd', () => ({ value: '/' }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('process.run', (_, e) => {
      const isIssue = e.argv[1] === 'issue'
      const asked = String(e.argv[3])
      const number = Number(asked.split('/').pop())
      // Numbers from 50 to 59 are pull requests, which `gh issue view` answers with a pull request address.
      const isPr = number >= 50 && number < 60
      const issue = { title: 'Show tickets', number, url: isPr ? asked.replace('/issues/', '/pull/') : asked }
      const stdout = JSON.stringify(isIssue ? issue : { ...PR, ...c.pr })
      const issueExit = number === 404 ? 1 : (c.issueExit ?? 0)

      return { value: { exitCode: isIssue ? issueExit : 0, stdout, stderr: '' } } as never
    })

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ ...BAND, surface } as never)
      const links = await ui.findAll({ type: 'Link' })
      // The kit writes a link's text as its address followed by its label.
      const shown = links.map(l => [l.props.href, l.text.slice(String(l.props.href).length)])
      // The branch's own PR is in the desktop app's activity panel, so the band leaves it out there.
      const prLinks = surface === 'desktop' ? [] : [[PR.url, `#9 ${c.pr.title ?? PR.title}`]]
      const prLabels = surface === 'desktop' ? [] : ['Related PR (open):']

      const labels = (await ui.findAll({ type: 'Text' })).map(t => t.text).filter(t => t.startsWith('Related'))
      const rows = (await ui.findAll({ type: 'Box' })).filter(b => b.props.columnGap === 1 && b.props.alignItems === 'flex-start')

      expect(labels).toEqual(c.url === null ? prLabels : ['Related ticket:', ...prLabels])
      expect(rows.length).toBe(labels.length)
      expect(shown).toEqual(c.url === null ? prLinks : [[c.url, c.label], ...prLinks])
      await ui.unmount()
    }
  })
}

const OTHER = 'https://github.com/o/r/pull/90'
const MISSING = 'https://github.com/o/r/pull/404'

const entry = (type: string, content: unknown, extra = {}) => JSON.stringify({ type, message: { content }, ...extra })
const prompt = (url: string) => entry('user', `review ${url}`)
const reply = (url: string) => entry('assistant', [{ type: 'text', text: `Reviewed ${url}` }])
const output = (url: string) => entry('user', [{ type: 'tool_result', content: url }])
const prLink = (url: string) => JSON.stringify({ type: 'pr-link', prUrl: url })

const TRANSCRIPTS = [
  { name: 'a PR under review', lines: [prompt(PR.url)], url: PR.url, onDesktop: true },
  { name: 'the PR the chat names most', lines: [prompt(OTHER), prompt(PR.url), reply(PR.url)], url: PR.url, onDesktop: true },
  { name: 'a PR the session opened', lines: [prompt(PR.url), prLink(PR.url)], url: PR.url, onDesktop: false },
  { name: 'the opened PR over one named more often', lines: [prLink(PR.url), prompt(OTHER), reply(OTHER)], url: PR.url, onDesktop: false },
  { name: 'the last PR the session opened', lines: [prLink(OTHER), prLink(PR.url)], url: PR.url, onDesktop: false },
  { name: 'the named PR when the opened one is missing', lines: [prLink(MISSING), prompt(PR.url)], url: PR.url, onDesktop: true },
  { name: 'the named PR over one in command output', lines: [output(OTHER), output(OTHER), prompt(PR.url)], url: PR.url, onDesktop: true },
  { name: 'no PR that only command output names', lines: [output(PR.url), output(prLink(PR.url))], url: null, onDesktop: false },
  { name: 'no PR that only text added by the app names', lines: [entry('user', PR.url, { isMeta: true })], url: null, onDesktop: false },
  { name: 'a PR after a line that is not valid JSON', lines: [`{"cut off ${OTHER}`, prompt(PR.url)], url: PR.url, onDesktop: true },
]

for (const c of TRANSCRIPTS) {
  test(`without a branch PR, the band finds ${c.name}`, async ($, on) => {
    on('session.cwd', () => ({ value: '/' }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('session.info', () => ({ value: { transcriptPath: '/t.jsonl' } }) as never)
    on('fs.read', () => ({ value: c.lines.join('\n') }) as never)
    // `gh pr view` without an address asks for the branch's PR, which does not exist here.
    on('process.run', (_, e) => {
      const url = String(e.argv[3])
      const exitCode = url.startsWith('https://') && url !== MISSING ? 0 : 1

      return { value: { exitCode, stdout: JSON.stringify({ ...PR, url }), stderr: '' } } as never
    })

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ ...BAND, surface } as never)
      const hrefs = (await ui.findAll({ type: 'Link' })).map(l => l.props.href)

      expect(hrefs).toEqual(c.url === null || (surface === 'desktop' && !c.onDesktop) ? [] : [c.url])
      await ui.unmount()
    }
  })
}

test('the links component draws the ticket and the PR in one row', async ($, on) => {
  // Another band draws the component inside its own row, as quota-band does.
  on('ui.render', { plugin: 'host', component: 'AbovePrompt' } as never, async ($: any, e: any) => {
    const { Box } = $.ui.resolve(e)
    return <Box>{await $.ui.render({ plugin: 'pr-link-band', component: 'links', props: {} })}</Box>
  })

  on('session.cwd', () => ({ value: '/' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', (_, e) => {
    const isIssue = e.argv[1] === 'issue'
    const issue = { title: 'Show tickets', number: 7, url: ISSUE }
    const stdout = JSON.stringify(isIssue ? issue : { ...PR, body: ISSUE })

    return { value: { exitCode: 0, stdout, stderr: '' } } as never
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({ plugin: 'host', component: 'AbovePrompt', props: { hasSurvey: false }, surface: 'terminal' } as never)
  const links = await ui.findAll({ type: 'Link' })

  expect(links.map(l => String(l.props.href))).toEqual([ISSUE, PR.url])
  await ui.unmount()
})
