import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Limit } from '../types'

const limits = atom({ plugin: 'quota-band', key: 'limits' } as const, [] as Limit[])

const tokens = atom({ plugin: 'quota-band', key: 'tokens' } as const, 0)

const cost = atom({ plugin: 'quota-band', key: 'cost' } as const, 0)

const fmt = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${n}`

const TRACK = '#2b3042'
const tone =(pct: number) => (pct >= 90 ? '#e5484d' : pct >= 70 ? '#f5a524' : pct >= 40 ? '#e9c46a' : '#6fcf97')

const until = (iso: string | undefined) => {
  if (!iso) return ''
  const ms = Date.parse(iso) - Date.now()
  if (!(ms > 0)) return ''
  const m = Math.round(ms / 60000)
  if (m < 60) return ` · resets ${m}m`
  const h = Math.floor(m / 60)
  if (h < 48) return ` · resets ${h}h${m % 60}m`
  return ` · resets ${Math.round(h / 24)}d`
}

const LABELS: Record<string, string> = { five_hour: '5h', seven_day: '7d' }

export const register: Register = (on, options) => {
  const hidden = new Set<string>()
  if (options.showFiveHour === false) hidden.add('five_hour')
  if (options.showSevenDay === false) hidden.add('seven_day')
  const showTokens = options.showTokens !== false
  const showCost = options.showCost !== false

  // What the row shows, and whether it shows every part (both bars, tokens and cost).
  const layout = (all: Limit[], total: number, usd: number) => {
    const shown = all.filter(l => LABELS[l.kind] && !hidden.has(l.kind))
    const hasTotals = showTokens && total > 0
    const hasCost = showCost && usd > 0

    return { shown, hasTotals, hasCost, isFull: shown.length === Object.keys(LABELS).length && hasTotals && hasCost }
  }

  on('session.start', async ($, e, next) => {
    try {
      const u = await $.session.usage()
      await update($, limits, () => u.rateLimits.map(l => ({ ...l })))
      const usd = u.cost?.usd ?? 0
      await update($, cost, () => usd)
    } catch {}
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('cost') && e.cost) {
      const usd = e.cost.usd
      await update($, cost, () => usd)
    }
    if (e.changed.includes('rateLimits')) {
      await update($, limits, () => e.rateLimits.map(l => ({ ...l })))
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const u = e.usage
    if (u && !e.agentId) {
      const n = u.input_tokens + u.output_tokens + u.cache_creation_input_tokens
      await update($, tokens, t => t + n)
    }
    return next(e)
  })

  // pr-link-band's own row would repeat the links the quota row carries, so the list leaves it out then.
  on('ui.render', { plugin: '*', component: 'AbovePromptList' }, async ($, e, next) => {
    const rows = e.props.rows
    if (!rows.some(r => r.plugin === 'quota-band') || !rows.some(r => r.plugin === 'pr-link-band')) return next(e)

    const { isFull } = layout(await read($, limits), await read($, tokens), await read($, cost))

    return next(isFull ? e : { ...e, props: { ...e.props, rows: rows.filter(r => r.plugin !== 'pr-link-band') } })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const all = await read($, limits)
    const total = await read($, tokens)
    const usd = await read($, cost)
    const { shown, hasTotals, hasCost, isFull } = layout(all, total, usd)
    if (e.props.hasSurvey || (shown.length === 0 && !hasTotals && !hasCost)) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    // A row that lacks a part has room, so the pull request and ticket links join it (they are an empty Box when pr-link-band is not installed).
    const links = isFull ? null : await $.ui.render({ plugin: 'pr-link-band', component: 'links', props: {} })
    return (
      <Box gap={3} flexWrap="nowrap" paddingX={2}>
        {shown.map(l => {
          const pct = Math.max(0, Math.min(100, l.percentUsed))
          const c = tone(pct)
          return (
            <Box key={l.kind} gap={2} flexGrow={1} alignItems="center">
              <Text dimColor>{LABELS[l.kind]}</Text>
              <Box flexGrow={1} borderStyle="round" borderColor={TRACK} backgroundColor={TRACK} padding={0} overflow="hidden">
                <Box flexGrow={1} height={0.5}>
                  {pct > 0 && <Box flexGrow={pct} backgroundColor={c} />}
                  {pct < 100 && <Box flexGrow={100 - pct} backgroundColor={TRACK} />}
                </Box>
              </Box>
              <Text bold color={c}>{pct}%</Text>
              <Text dimColor>{until(l.resetsAt).replace(' · resets ', '↻ ')}</Text>
            </Box>
          )
        })}
        {(hasTotals || hasCost) && (
          <Box gap={3}>
            {hasTotals && (
              <Text wrap="truncate">
                <Text bold>{fmt(total)}</Text>
                <Text dimColor> tokens</Text>
              </Text>
            )}
            {hasCost && <Text color="#6fcf97" bold>${usd.toFixed(2)}</Text>}
          </Box>
        )}
        {links}
      </Box>
    )
  })
}
