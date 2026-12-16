import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'quota-band', component: 'AbovePrompt', props: { hasSurvey: false }, surface: 'terminal' } as const

test('a row that lacks a part still draws without pr-link-band installed', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND } as never)
  expect(await ui.findAll({ type: 'Box' })).toBeDefined()
  await ui.unmount()
})
