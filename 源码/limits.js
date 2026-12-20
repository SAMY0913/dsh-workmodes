import {readPlan,receipt} from './index.js'
import {wakeQueue,members} from './roster.js'
const outstanding=new WeakMap()
const fail=text=>({kind:'error',text})
const saved=({host,limit,parallel,watch,ticket})=>({kind:'success',text:ticket?receipt+JSON.stringify({host,limit,parallel,watch,ticket}):
  '下级上限 '+limit+' 名 · 并发 '+parallel+' · 宿主 '+(host??'默认')+' · 监工'+(watch?'开启':'关闭')})
export async function configure(ctx,agent,arg,signal){
  const s=readPlan(agent.session)
  const req=outstanding.get(agent)
  if(arg.startsWith('notice ')){
    if(!req||arg!=='notice '+req.secret)return fail('无有效申请。')
    return saved({...s,ticket:req.closed?null:req.ticket})
  }
  if(arg.startsWith('vote ')){
    const [,id,n,confirm]=arg.split(' ')
    const add=Number(n)
    if(!req||req.closed||s.ticket?.id!==id||id!==req.ticket.id||Date.now()>=req.ticket.expires||
      !Number.isInteger(add)||add<0||add>req.ticket.extra||s.limit+add>25||add&&s.limit+add>20&&confirm!=='confirm')
      return fail('申请已处理、已过期或未经高消耗确认。')
    req.closed=true
    return saved({...s,host:ctx.subagents.capacityOf(agent).limit,limit:s.limit+add,ticket:null})
  }
  const match=/^plan ([5-9]|1\d|2[0-5]) (8|10|12) (on|off)( confirm)?$/.exec(arg)
  if(!match)return fail('请设置 5 至 25 名下级，并发 8、10 或 12。')
  const limit=Number(match[1]),parallel=Number(match[2]),watch=match[3]==='on'
  if(limit>20&&!match[4])return fail('超过 20 名会增加 Token 消耗，请在面板中确认。')
  const idle=()=>!outstanding.has(agent)&&agent.status==='idle'&&!ctx.subagents.capacityOf(agent).running
  if(!idle())return fail('运行中请通过扩编申请调整名额。')
  const rows=await members(ctx,agent,signal)
  if(!idle()||rows.some(r=>r.kind==='diagnostic'||r.activity==='running'))return fail('请等待当前任务结束并确认成员目录完整。')
  return saved({host:ctx.subagents.capacityOf(agent).limit,limit,parallel,watch,ticket:null})
}
export async function requestStaff(ctx,agent,args,signal){
  const initial=readPlan(agent.session)
  if(outstanding.has(agent))return '已有申请待处理，请先完成其他工作。'
  if(!Number.isInteger(args.extra)||args.extra<1||args.extra>5||args.extra+initial.limit>25||
    typeof args.reason!=='string'||!args.reason.trim())throw Error('每次申请 1 至 5 名，总上限 25，须提供原因。')
  const ticket={id:crypto.randomUUID(),reason:args.reason.trim().slice(0,240),extra:args.extra,expires:Date.now()+180000}
  const req={ticket,secret:crypto.randomUUID(),closed:false}
  outstanding.set(agent,req)
  const publish=async sig=>{
    const r=await ctx.commands.execute(agent,'/workmode notice '+req.secret,[],sig)
    if(r.result?.kind!=='success')throw Error('无法显示申请，维持原编制。')
  }
  try{
    await publish(signal)
    while(Date.now()<ticket.expires){
      signal.throwIfAborted()
      const s=readPlan(agent.session)
      if(s.ticket?.id!==ticket.id){
        wakeQueue(agent.id)
        return s.limit>initial.limit?'用户已批准，现有下级上限 '+s.limit+'，请重新查看 staffing。':'用户未批准，请复用现有成员。'
      }
      await new Promise(resolve=>setTimeout(resolve,400))
    }
    return '用户未确认，维持原编制。'
  }finally{
    req.closed=true
    if(readPlan(agent.session).ticket?.id===ticket.id)await publish(AbortSignal.timeout(1500)).catch(()=>{})
    outstanding.delete(agent)
  }
}
