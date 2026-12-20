import {readPlan,readFixed} from './index.js'
import {WATCH,startMember,members} from './roster.js'

const steps=new Map()
export function track(id,row){
  if(!id)return
  if(row)steps.set(id,row)
  else steps.delete(id)
}
export function advanced(agent){
  const progress=steps.get(agent.id)
  if(progress)progress.progress=Date.now()
}
const states=new WeakMap(),reviews=new WeakMap(),lastReview=new WeakMap()
export function isWatcher(ctx,agent){
  try{return ctx.subagents.namesOf?.(agent).self===WATCH}catch{return false}
}
export function diagnose(rows,since,now){
  const left=rows.filter(r=>!r.done)
  if(!left.length)return ''
  if(rows.every(r=>!r.start)&&now-since>=180000)return '整个部门排队超过 3 分钟，仍未开工。优先检查空位与依赖。'
  if(left.length===1&&rows.length>1&&left[0].start&&
    now-Math.max(left[0].start,...rows.map(r=>r.done||0))>=300000)
    return '同批仅剩 '+left[0].name+' 独自工作超过 5 分钟。'
  const slow=left.find(r=>r.start&&now-(r.progress||r.start)>=600000)
  if(slow)return slow.name+' 超过 10 分钟无新步骤，检查长命令、阻塞或审批。'
  const heavy=left.find(r=>r.start&&now-r.start>=300000&&r.paths>=6&&r.paths>2*(rows.reduce((s,j)=>s+j.paths,0)-r.paths)/Math.max(1,rows.length-1))
  return heavy?'写入范围集中在 '+heavy.name+'，需核对可独立交付的剩余工作。':''
}
function state(agent){
  if(!states.has(agent))states.set(agent,new Set())
  return states.get(agent)
}
export function alertParent(agent,text){
  let found=false
  for(const r of state(agent))if(!r.interrupted){
    found=true;r.interrupted=true
    r.alert.resolve(text+' 工作仍在运行。不要重复派单。需要时先协调独立范围，最后调用 wait_staff 收齐原结果。')
  }
  return found
}
export async function collect(agent){
  const entries=[...state(agent)].filter(r=>r.interrupted)
  const results=await Promise.all(entries.map(r=>r.result))
  for(const r of entries)state(agent).delete(r)
  return results.map(r=>r.error?String(r.error):typeof r.value==='string'?r.value:r.value.name+' · '+r.value.status+'\n'+r.value.summary).join('\n\n')||'没有待回收的批次。'
}
export async function hold(agent,promise,notice){
  const entry={result:promise.then(value=>({value}),error=>({error})),alert:Promise.withResolvers()}
  state(agent).add(entry)
  const res=await Promise.race([entry.result,entry.alert.promise])
  if(typeof res==='string')return notice(res)
  state(agent).delete(entry)
  if(res.error)throw res.error
  return res.value
}
export function attachDrain(ctx){
  ctx.on('agent/turn-stopping',async({agent,signal})=>{
    if(!agent||!states.get(agent)?.size||signal.aborted)return
    const summary=await collect(agent)
    if(!signal.aborted)agent.steer({id:crypto.randomUUID(),role:'user',source:{kind:'agent-message',form:'relay',senderSessionId:agent.id},
      content:[{type:'text',text:'鲸队已收齐先前批次，请核验后再交付。\n'+summary}]})
  })
}
export function report(ctx,agent,{advice,escalate}){
  if(!isWatcher(ctx,agent))throw Error('仅监工可以提交巡检建议。')
  const root=ctx.subagents.rootOf(agent),review=reviews.get(root)
  if(!review||!advice?.trim())throw Error('此轮巡检已结束或建议为空。')
  review.send(advice.slice(0,800),escalate===true)
  return '已记录，直接结束本轮。'
}
export const watchPrompt='你的身份是监工。直属总经理，使用二级固定档位。只根据本轮统计判断有无可安全转交的独立工作，不能操作项目、修改权限或派单。只调用一次 review_team，给出简短建议。仅跨部门、确需扩编时设置 escalate=true。若只在等待依赖就建议继续等待。'
const patrols=new WeakMap()
export function departmentIssue(list,id,since,now){
  const children=list.filter(r=>r.parentId===id)
  if(!children.length&&now-since>=300000)return '部门活跃超过 5 分钟，尚未建立工作组，请判断是否有独立任务。'
  if(children.length>1&&children.filter(r=>r.activity==='running').length===1&&now-since>=600000)
    return '部门运行超过 10 分钟，当前仅一组活跃，另有可复用成员。请核实是否需要协助。'
  return ''
}
export function patrol(ctx,agent,enabled){
  const stop=patrols.get(agent)
  if(!enabled){
    stop?.()
    patrols.delete(agent)
  }else if(!stop&&!isWatcher(ctx,agent)&&readPlan(ctx.subagents.rootOf(agent).session).watch){
    const controller=new AbortController()
    const close=monitor(ctx,agent,null,controller.signal)
    patrols.set(agent,()=>{close();controller.abort()})
  }
}
export function monitor(ctx,agent,rows,signal){
  const root=ctx.subagents.rootOf(agent)
  if(!readPlan(root.session).watch)return ()=>{}
  let previous='',closed=false,busy=false,reported=false
  const since=Date.now()
  const check=async()=>{
    if(busy||closed||signal.aborted||reported)return
    const now=Date.now()
    if(!rows&&states.get(agent)?.size){previous='';return}
    const directory=rows?null:await members(ctx,root,signal)
    const issue=rows?diagnose(rows,since,now):departmentIssue(directory,agent.id,since,now)
    if(!issue||issue!==previous){previous=issue;return}
    if(reviews.has(root))return
    const list=directory??await members(ctx,root,signal)
    if(closed||reviews.has(root)||signal.aborted)return
    const cap=ctx.subagents.capacityOf(root),plan=readPlan(root.session)
    const snapshot=list.filter(r=>r.depth===1&&r.name!==WATCH&&r.activity==='running').map(d=>{
      const groups=list.filter(r=>r.parentId===d.id)
      return d.name+' 活动 '+groups.filter(r=>r.activity==='running').length+'/'+groups.length+' 组'
    }).join('，')
    const dept=ctx.subagents.namesOf(agent).self
    const note=dept+' · '+issue+' '+snapshot+'。下级在岗 '+cap.running+'/'+plan.limit+'。'+(rows??[]).map(r=>
      r.name+' '+r.label+' '+(r.done?'已结束':r.start?'执行 '+Math.floor((now-r.start)/60000)+' 分钟':'等待')+'，申报 '+r.paths+' 条路径').join('；')
    const notify=text=>{
      if(!alertParent(agent,text)&&!closed&&!signal.aborted&&agent.status==='running')
        void ctx.subagents.sendMessage(root,agent.id,[{type:'text',text}],{signal}).catch(()=>{})
    }
    const local=()=>notify('本地巡检 · '+note+'。请检查依赖，先复用空闲组。')
    if(cap.running>=Math.min(plan.parallel,cap.limit)||now-(lastReview.get(root)||0)<300000){
      reported=true;local();return
    }
    busy=true
    const review={send(advice,escalate){
      if(closed||reported||signal.aborted)return
      reported=true
      const text='监工建议 · '+dept+' · '+issue+' '+advice
      notify(text)
      if(escalate&&!alertParent(root,text+' 请协调跨部门资源，确需扩编时调用 request_staff。')&&root.status==='running')
        void ctx.subagents.sendMessage(agent,root.id,[{type:'text',text}],{signal}).catch(()=>{})
    }}
    reviews.set(root,review)
    const existing=list.find(r=>r.name===WATCH)
    try{
      const prompt=[{type:'text',text:note+'。'+watchPrompt}]
      if(existing){
        if(existing.activity==='running')return
        await ctx.subagents.sendMessage(root,existing.id,prompt,{signal})
        lastReview.set(root,now)
        for(let i=0;i<90&&!reported&&!closed&&!signal.aborted;i++)await new Promise(r=>setTimeout(r,1000))
      }else{
        const {provider,model}=root.model.current()
        const child=await startMember(ctx,{provider:'spawn',parent:root,signal,name:WATCH,label:'监工 · 负载巡检',
          delivery:'caller',maxDepth:2,prompt,agentOptions:{provider,model,reasoningEffort:readFixed(root.session)?.[1]??'high'}},'company',1)
        if(child){
          lastReview.set(root,now)
          const stop=()=>{void child.dispose().catch(()=>{})}
          const timer=setTimeout(stop,90000)
          signal.addEventListener('abort',stop,{once:true})
          try{await child.result}finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
        }
      }
    }finally{
      reviews.delete(root)
      if(!reported&&!closed&&!signal.aborted){reported=true;local()}
      busy=false
    }
  }
  const timer=setInterval(()=>{check().catch(()=>{})},60000)
  timer.unref?.()
  return ()=>{closed=true;clearInterval(timer)}
}
