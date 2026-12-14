export type Pr = { url: string; number: number; title: string; state: string; isDraft: boolean; isSessionPr: boolean }
export type Ticket = { url: string; label: string }

declare module 'claude-code' {
  interface PluginState {
    'pr-link-band': { pr: Pr | null; ticket: Ticket | null }
  }
}
