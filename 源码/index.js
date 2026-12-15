// The sole host contribution is a read-only view over DSH's own command events.
// No project files, profile defaults, model routes or standalone logs are written.
import { z } from 'zod/v4'
export const name = 'workmodes'
export const inject = ['sessionProjections']
const stateSchema = z.object({ mode: z.enum(['solo','team','company']).nullable(), pending: z.string().nullable() })
export const modes = { solo:'个人', team:'团队', company:'公司' }
export const levels = ['off','low','high','max']
const choice=z.enum(levels)
const tierSchema=z.tuple([choice,choice,choice])
const settingsSchema=z.object({fixed:tierSchema.nullable(), pending:z.array(z.string())})
let handle,settings
export function readFixed(session){
  return settings?.stateOf(session)?.fixed ?? null
}
export function foldSettings(state,{type,data}){
  if(state.fixed)return state
  if(type==='command/run' && data.name==='workmode' && /^lock\s/i.test(data.args?.trim()||''))
    return {...state,pending:[...state.pending,data.commandId]}
  if(type!=='command/done'||!state.pending.includes(data.commandId))return state
  const parts=data.kind==='success' && /^本对话档位已锁定 · (\w+) → (\w+) → (\w+)$/.exec(data.text||'')
  const parsed=parts && tierSchema.safeParse(parts.slice(1))
  if(parsed?.success)return {fixed:parsed.data,pending:[]}
  return {...state,pending:state.pending.filter(x=>x!==data.commandId)}
}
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
  settings = await ctx.sessionProjections.register({
    key:'workmodesLevels',stateVersion:1,stateSchema:settingsSchema,
    init:()=>({fixed:null,pending:[]}),apply:foldSettings,
    wire:{viewSchema:settingsSchema.shape.fixed,view:s=>s.fixed}
  })
  handle = await ctx.sessionProjections.register({
    key:'workmodesV1', stateVersion:1, stateSchema,
    init:()=>({mode:null,pending:null}), apply:reduceMode,
    wire:{viewSchema:stateSchema.shape.mode, view:s=>s.mode}
  })
}
