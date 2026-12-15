// Count identities, including dormant agents, across all modes in one root conversation.
export const MAX_PEOPLE=13
export const MAX_BATCH=4
const queues=new Map()
const workers=new Map()
export function budget(rows,capacity,mode,depth,parentId) {
  if(rows.some(r=>r.kind==='diagnostic'))throw Error('成员目录不完整。请先恢复会话，再新增成员。')
  const live=rows.filter(r=>r.activity==='running')
  const departments=rows.filter(r=>r.depth===1&&r.name?.startsWith('co-'))
  const unstaffed=departments.filter(d=>!rows.some(r=>r.parentId===d.id))
  const activeDepts=departments.filter(d=>d.activity==='running')
  const waiting=activeDepts.filter(d=>!live.some(r=>r.parentId===d.id))
  const manager=mode==='company' && depth===1
  const slots=Math.max(0,capacity.limit-capacity.running)
  const left=MAX_PEOPLE-1-rows.length
  // A new department needs two places. First workers may use their own reserve.
  const freeIds=left-unstaffed.filter(d=>d.id!==parentId).length
  const freeSlots=slots-waiting.filter(d=>d.id!==parentId).length
  let available=Math.floor(Math.min(freeIds,freeSlots)/(manager?2:1))
  if(manager)available=Math.min(available,Math.floor(capacity.limit/2)-activeDepts.length)
  if(mode==='solo'||depth>(mode==='team'?1:2))available=0
  // Planning counts identities, not simultaneous tool calls. Hold one identity
  // per other unstaffed department, but lend idle runtime slots to waiting work.
  const worker=mode==='company'&&depth===2
  const plan=worker?Math.max(0,Math.min(MAX_BATCH,freeIds)):0
  const pool=MAX_PEOPLE-1-rows.filter(r=>r.depth!==2).length
  const share=Math.min(plan,Math.floor(pool/Math.max(1,departments.length)))
  return {plan,share,immediate:worker?Math.min(plan,slots):Math.max(0,available),canHire:freeIds>=(manager?2:1),people:rows.length+1,limit:MAX_PEOPLE,active:capacity.running,parallel:capacity.limit,
    available:Math.max(0,available),reserved:unstaffed.length}
}
export async function getBudget(ctx,parent,mode,depth,signal) {
  const root=ctx.subagents.rootOf(parent)
  const rows=await ctx.subagents.listDescendants(root.id,signal)
  signal.throwIfAborted()
  return budget(rows,ctx.subagents.capacityOf(parent),mode,depth,parent.id)
}
// Serialize just the read + startup. Never hold this lock while awaiting a result:
// a department may already be trying to start its first worker.
async function admit(ctx,spec,mode,depth){
  const {parent,signal}=spec
  const id=ctx.subagents.rootOf(parent).id
  const previous=queues.get(id)
  let release
  const gate=new Promise(resolve=>{release=resolve})
  queues.set(id,gate)
  try{
    await previous
    signal.throwIfAborted()
    const b=await getBudget(ctx,parent,mode,depth,signal)
    const isWorker=mode==='team'||depth===2
    const batch=workers.get(id)
    if(!b.immediate && b.canHire && batch?.size)return {wait:Promise.race([...batch])}
    if(!b.immediate)throw Error('名额已满或已为部门预留。全会话 '+b.people+'/'+b.limit+' 人，下级活动 '+b.active+'/'+b.parallel+'。优先用 send_message 复用原成员。仅并发不足时可分批执行。')
    const child=await ctx.subagents.startActivation(spec)
    if(isWorker){
      const group=workers.get(id)??new Set()
      workers.set(id,group)
      const done=Promise.resolve(child.result).then(()=>{},()=>{}).finally(()=>{
        group.delete(done)
        if(!group.size&&workers.get(id)===group)workers.delete(id)
      })
      group.add(done)
    }
    return {child}
  }finally{
    release()
    if(queues.get(id)===gate)queues.delete(id)
  }
}
export async function startMember(ctx,spec,mode,depth){
  const {signal}=spec
  for(;;){
    const {child,wait}=await admit(ctx,spec,mode,depth)
    if(child)return child
    signal.throwIfAborted()
    let stop
    const aborted=new Promise((_,reject)=>{
      stop=()=>reject(signal.reason)
      signal.addEventListener('abort',stop,{once:true})
    })
    try{await Promise.race([wait,aborted])}
    finally{signal.removeEventListener('abort',stop)}
  }
}
