export type Limit = { kind: string; percentUsed: number; resetsAt?: string }

declare module 'claude-code' {
  // Declared here so quota-band can draw pr-link-band's links beside its own bars.
  interface PluginComponents {
    'pr-link-band': { links: Record<string, never> }
  }
  interface PluginState {
    'quota-band': { limits: Limit[]; tokens: number; cost: number }
  }
}
