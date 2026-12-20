import {readPlan} from './index.js'
export const MAX_BATCH=4
export const WATCH='wm-watch'
const locks=new Map(),waiters=new Map(),firstDispatch=new WeakMap()
// A newly detached parent's catalog can transiently omit its children. Keep
// identities for this root's lifetime and take live status from DSH when present.
const knownMembers=new WeakMap(),pending=new WeakMap()
// DSH may serialize tool calls from a single model reply. Do not let that
// turn one oversized dispatch into multiple implicit waves.
const dispatchSteps=new WeakMap()
export function beginDispatchStep(agent){
  dispatchSteps.set(agent,{used:0})
}
function queue(root){
  if(!pending.has(root))pending.set(root,new Set())
  return pending.get(root)
}
function identities(root){
  if(!knownMembers.has(root))knownMembers.set(root,new Map())
  return knownMembers.get(root)
}
export async function members(ctx,root,signal){
  const rows=await ctx.subagents.listDescendants(root.id,signal)
  signal.throwIfAborted()
  const known=identities(root),seen=new Set()
  for(const row of rows){
    seen.add(row.id)
    if(row.kind!=='diagnostic'&&!known.has(row.id)){
      const {id,name,parentId,depth}=row
      known.set(id,{id,name,parentId,depth,activity:'inactive'})
    }
  }
  return rows.concat([...known.values()].filter(row=>!seen.has(row.id)))
}
export function budget(rows,capacity,mode,depth,parentId,planSettings){
  if(rows.some(r=>r.kind==='diagnostic'))throw Error('成员目录不完整。请先恢复会话，再新增成员。')
  const parallel=Math.min(capacity.limit,planSettings?.parallel??capacity.limit)
  const limit=(planSettings?.limit??12)+1
  const live=rows.filter(r=>r.activity==='running')
  const reserveWatch=mode==='company'&&planSettings?.watch&&!live.some(r=>r.name===WATCH)?1:0
  const queued=rows.filter(r=>r.activity==='queued')
  const occupied=Math.max(capacity.running,live.length)+queued.length
  const departments=[...live,...queued].filter(r=>r.depth===1&&r.name?.startsWith('co-'))
  const unstaffed=departments.filter(d=>!rows.some(r=>r.parentId===d.id))
  const activeDepts=departments.filter(d=>d.activity==='running')
  const waiting=activeDepts.filter(d=>!live.some(r=>r.parentId===d.id))
  const manager=mode==='company'&&depth===1
  const slots=Math.max(0,parallel-capacity.running)
  const left=limit-1-occupied-reserveWatch
  const freeIds=left-unstaffed.filter(d=>d.id!==parentId).length
  const freeSlots=slots-waiting.filter(d=>d.id!==parentId).length
  let available=Math.floor(Math.min(freeIds,freeSlots)/(manager?2:1))
  if(manager)available=Math.min(available,Math.floor(parallel/2)-activeDepts.length)
  if(mode==='solo'||depth>(mode==='team'?1:2))available=0
  const worker=mode==='company'&&depth===2
  const plan=worker?Math.max(0,Math.min(MAX_BATCH,freeIds)):0
  const pool=limit-1-reserveWatch-[...live,...queued].filter(r=>r.depth!==2).length
  const share=Math.min(plan,Math.round(pool/Math.max(1,departments.length)))
  return {plan,share,immediate:worker?Math.min(plan,slots):Math.max(0,available),canHire:freeIds>=(manager?2:1),
    people:occupied+1,queued:queued.length,history:rows.filter(r=>r.activity==='inactive').length,
    limit,active:capacity.running,parallel,slots,activeDepts:activeDepts.length,
    otherFirst:waiting.filter(d=>d.id!==parentId&&!rows.some(r=>r.parentId===d.id&&r.activity==='inactive')).length,
    available:Math.max(0,available),reserved:unstaffed.length+reserveWatch}
}
export async function getBudget(ctx,parent,mode,depth,signal){
  const root=ctx.subagents.rootOf(parent)
  const rows=await members(ctx,root,signal)
  signal.throwIfAborted()
  return budget([...rows,...queue(root)],ctx.subagents.capacityOf(parent),mode,depth,parent.id,readPlan(root.session))
}
export function wakeQueue(id){
  if(id===undefined){for(const key of [...waiters.keys()])wakeQueue(key);return}
  for(const fn of [...waiters.get(id)??[]])fn()
}
function sleepUntilSlot(id,signal){
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const listeners=waiters.get(id)??new Set()
    waiters.set(id,listeners)
    const wake=()=>{
      clearTimeout(timer);listeners.delete(wake)
      if(!listeners.size)waiters.delete(id)
      signal.removeEventListener('abort',wake)
      if(signal.aborted)reject(signal.reason)
      else resolve()
    }
    const timer=setTimeout(wake,2000)
    listeners.add(wake)
    signal.addEventListener('abort',wake,{once:true})
  })
}
export function reserveFirst(now,first,otherFirst,slots){
  return first!==undefined&&now-first<90000&&otherFirst>=slots&&otherFirst>0
}
// Hold the per-conversation lock for admission only. Recheck capacity after
// every release, including send_message resumes, and after a missed event.
async function admit(root,signal,tryStart){
  const id=root.id
  for(;;){
    const prev=locks.get(id)
    const gate=Promise.withResolvers()
    locks.set(id,gate.promise)
    let wait
    try{
      await prev
      signal.throwIfAborted()
      const result=await tryStart()
      if(result)return result.value
      wait=sleepUntilSlot(id,signal)
    }finally{
      gate.resolve()
      if(locks.get(id)===gate.promise)locks.delete(id)
    }
    await wait
  }
}
function uniqueName(rows,parentId,name){
  const siblings=rows.filter(r=>r.parentId===parentId)
  if(siblings.some(r=>r.name===name&&r.activity!=='inactive'))throw Error('同名任务仍在进行或排队，请核对 '+name)
  const used=new Set(siblings.map(r=>r.name))
  if(!used.has(name))return name
  for(let i=2;;i++){
    const tail='-'+i,candidate=name.slice(0,24-tail.length)+tail
    if(!used.has(candidate))return candidate
  }
}
export async function startMember(ctx,spec,mode,depth){
  const {parent,signal}=spec,root=ctx.subagents.rootOf(parent)
  const step=spec.name===WATCH?null:dispatchSteps.get(parent)
  const cost=mode==='company'&&depth===1?2:1
  if(step){
    const plan=readPlan(root.session)
    if(step.used+cost>plan.limit-Number(mode==='company'&&plan.watch))
      throw Error('这一轮派单已达名额上限。请先核验本轮结果，再开始下一步。')
    step.used+=cost
  }
  const line=queue(root)
  const ticket={id:Symbol(),name:spec.name,parentId:parent.id,depth,activity:'queued'}
  try{return await admit(root,signal,async()=>{
    const rows=await members(ctx,root,signal)
    const others=[...rows,...[...line].filter(r=>r!==ticket)]
    const b=budget(others,ctx.subagents.capacityOf(parent),mode,depth,parent.id,readPlan(root.session))
    if(spec.name===WATCH){
      if(!readPlan(root.session).watch||b.people>=b.limit||!b.slots||waiters.get(root.id)?.size)return {value:null}
    }else{
      const worker=mode==='company'&&depth===2
      if(!line.has(ticket))ticket.name=uniqueName(others,parent.id,spec.name)
      if(worker&&firstDispatch.get(root)===null)firstDispatch.set(root,Date.now())
      if(b.canHire&&((worker&&reserveFirst(Date.now(),firstDispatch.get(root),b.otherFirst,b.slots))||
         (!b.immediate&&b.active>b.activeDepts))){
        line.add(ticket)
        return
      }
      if(!b.immediate)throw Error('名额已满或已预留。当前下级 '+(b.people-1)+'/'+(b.limit-1)+'，并发 '+b.active+'/'+b.parallel+'。完工后自动释放。')
    }
    const child=await ctx.subagents.startActivation({...spec,name:ticket.name})
    line.delete(ticket)
    const entry={id:child.childId,name:ticket.name,parentId:parent.id,depth,activity:'running'}
    if(entry.id)identities(root).set(entry.id,entry)
    if(mode==='company'&&depth===1&&spec.name!==WATCH&&b.activeDepts===0)firstDispatch.set(root,null)
    const wake=()=>{entry.activity='inactive';wakeQueue(root.id)}
    Promise.resolve(child.result).then(wake,wake)
    return {value:child}
  })}catch(error){
    if(step)step.used-=cost
    throw error
  }finally{if(line.delete(ticket))wakeQueue(root.id)}
}
export async function deliver(ctx,exec,next,mode){
  const {agent,signal}=exec,root=ctx.subagents.rootOf(agent)
  const target=exec.arguments.agent
  if(target==='lead')return next()
  const id=await ctx.subagents.resolveName(agent,target,signal)
  return admit(root,signal,async()=>{
    const rows=await members(ctx,root,signal)
    const row=rows.find(r=>r.id===id)
    const cap=ctx.subagents.capacityOf(agent)
    const max=Math.min(cap.limit,readPlan(root.session).parallel)
    if(row&&row.activity==='inactive'){
      // A returning member needs one seat, even when it is a manager
      // receiving a report from a previously dispatched worker.
      const b=budget([...rows,...queue(root)],cap,mode,mode==='company'?2:1,row.parentId,readPlan(root.session))
      if(!b.canHire)
        throw Error('唤醒历史成员需要空闲名额。请等待当前成员交付，或申请扩编。')
    }
    if(row?.depth===1&&row.activity!=='running'&&row.name?.startsWith('co-')&&
       rows.filter(r=>r.depth===1&&r.activity==='running'&&r.name?.startsWith('co-')).length>=Math.floor(max/2))
      throw Error('请保留工作组的并发位，待其他部门完成后再唤醒该部门。')
    if(row&&row.activity!=='running'&&cap.running>=max){
      if(agent.session?.header?.delegationDepth===2||!rows.some(r=>r.activity==='running'&&r.id!==agent.id&&r.depth===(row.name?.startsWith('tm-')?1:2)))
        throw Error('当前并发已满，先完成手头工作后再复用该成员。')
      return
    }
    return {value:await next()}
  })
}
