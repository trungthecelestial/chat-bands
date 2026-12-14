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
  { name: 'no ticket', pr: { body: 'Fixes a typo' }, url: null, label: null },
]

for (const c of CASES) {
  test(`the band shows the PR with ${c.name}`, async ($, on) => {
    on('session.cwd', () => ({ value: '/' }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('process.run', (_, e) => {
      const isIssue = e.argv[1] === 'issue'
      const stdout = JSON.stringify(isIssue ? { title: 'Show tickets' } : { ...PR, ...c.pr })

      return { value: { exitCode: isIssue ? (c.issueExit ?? 0) : 0, stdout, stderr: '' } } as never
    })

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ ...BAND, surface } as never)
      const links = await ui.findAll({ type: 'Link' })
      // The kit writes a link's text as its address followed by its label.
      const shown = links.map(l => [l.props.href, l.text.slice(String(l.props.href).length)])
      const prLink = [PR.url, '#9 Add a band']

      const labels = (await ui.findAll({ type: 'Text' })).map(t => t.text).filter(t => t.startsWith('Related'))
      const rows = (await ui.findAll({ type: 'Box' })).filter(b => b.props.columnGap === 1 && b.props.alignItems === 'flex-start')

      expect(labels).toEqual(c.url === null ? ['Related PR (open):'] : ['Related ticket:', 'Related PR (open):'])
      expect(rows.length).toBe(labels.length)
      expect(shown).toEqual(c.url === null ? [prLink] : [[c.url, c.label], prLink])
      await ui.unmount()
    }
  })
}
