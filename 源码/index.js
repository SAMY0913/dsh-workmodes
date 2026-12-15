// The sole host contribution is a read-only view over DSH's own command events.
// No project files, profile defaults, model routes or standalone logs are written.
import { z } from 'zod/v4'
export const name = 'workmodes'
export const inject = ['sessionProjections']
const stateSchema = z.object({ mode: z.enum(['solo','team','company']).nullable(), pending: z.string().nullable() })
export const modes = { solo:'个人', team:'团队', company:'公司' }
let handle
export function readMode(session, fallback) {
  return handle?.stateOf(session)?.mode ?? fallback
}
export function reduceMode(state, { type, data }) {
  if (type === 'command/run' && data.name === 'workmode') return {...state, pending:data.commandId}
  if (type !== 'command/done' || state.pending === null || data.commandId !== state.pending) return state
  const mode = data.kind === 'success' && Object.keys(modes).find(k => data.text?.startsWith('工作模式 · '+modes[k]+'模式'))
  return {mode:mode || state.mode, pending:null}
}
export async function apply(ctx) {
  handle = await ctx.sessionProjections.register({
    key:'workmodesV1', stateVersion:1, stateSchema,
    init:()=>({mode:null,pending:null}), apply:reduceMode,
    wire:{viewSchema:stateSchema.shape.mode, view:s=>s.mode}
  })
}
