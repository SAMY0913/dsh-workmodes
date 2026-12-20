import { modes, readMode, readFixed, levels } from './index.js'
import {readPlan} from './index.js'
import { startMember, getBudget, MAX_BATCH, deliver, wakeQueue, beginDispatchStep } from './roster.js'
import {configure,requestStaff} from './limits.js'
import {patrol,track,advanced,isWatcher,attachDrain,monitor,report,watchPrompt,alertParent,hold,collect} from './supervision.js'
export const name = 'workmodes-policy'
export const inject = ['subagents','tools','commands','systemPrompt','llm']
export const roles = {
  solo:['个人执行者'],
  team:['团队负责人','执行成员'],
  company:['总经理','部门负责人','工作组']
}
const duties = {
  个人执行者:'亲自规划、执行、检查并交付。禁止委派。',
  团队负责人:'明确目标、接口和验收标准，把可独立完成的任务分给执行成员。负责集成和复验。',
  执行成员:'按任务书执行并自检。遇到依赖或越界事项向负责人报告。不得继续派单。',
  总经理:'负责创意、目标、技术决策、部门组建、资源协调与最终审批。对实施任务，按独立交付物决定部门数量，用 subagent 建立部门，任务书只规定目标、优先级、接口和验收，不限定组数，不要求负责人先自己写。部门负责人按工作量用 assign_workgroups 一次提交多个平级工作组。严禁要求工作组再招人，公司只有三级，没有第四级。各部门按工作量分组，重任务可带多个同级工作组，避免预建空岗。跨部门先分配边界，再核对真实层级。共享文件指定唯一负责人。审核真实产物与测试结果，集成后亲自复验，再向用户报告。',
  部门负责人:'先盘点可独立交付的模块及工作量，定接口和写入边界后尽早分工，自己负责共享基础、难点、集成及复验。优先复用已有组。新建组只用 assign_workgroups，一次提交全部独立工作，工具会等待整批结束。两块独立重活分两组，三个以上独立模块按工作量和编制分 2 到 4 组，重活单列，轻活可合并。不要把多个独立大模块压给一个组。单一小任务、不可分的依赖或编制受限才只派一组，写明具体原因。即时空位只影响开工时间。建议人数由你调整。所有工作组必须互为同级，禁止让工作组再招人。用 send_message 找原组返工。向上级汇报实际组数、分工和核验结果。',
  工作组:'亲自执行任务书中的工作，限于分配范围，完成自检。禁止继续委派。'
}
export function depthOf(agent) {
  return Math.max(agent.options?.subagentDepth ?? 0, agent.session.header.delegationDepth ?? 0)
}
export function profile(mode, depth, fixed) {
  const role=roles[mode]?.[depth]
  if(typeof role!=='string') throw Error('此模式不允许继续派单')
  return {role,effort:fixed?.[depth] ?? (depth>0 && depth===roles[mode].length-1?'low':'high')}
}
export function guidance(mode,depth,fixed) {
  const {role,effort}=profile(mode,depth,fixed)
  return [
    modes[mode]+'模式 · '+roles[mode].join(' → ')+'。你的身份是'+role+'，固定思考强度 '+effort+'。',
    duties[role],
    depth?'以直属上级的任务书为目标。交付时向直属上级发送成果位置、执行证据、验收结论、未决风险。':'以用户最新授权的任务为目标。仅咨询时直接讨论。只有用户决定重大取舍、外发、付费及不可逆操作。内部审批只负责质量。',
    depth<roles[mode].length-1?'下级上限由用户设定，详见 staffing。出现巡检建议时处理后调用 wait_staff 等待原批次，避免重复派发。部门确需跨部门协助或扩编时用 send_message 联系 lead，明确写出“跨部门”或“扩编”。仅总经理或团队负责人可用 request_staff 申请，未经用户批准不得超额。只计算当下在岗和排队的下级。完工即归还名额。历史成员可用 send_message 唤醒，唤醒重新占位。先用 staffing 查看剩余名额，再查 list_agents。原任务返工优先叫回旧组，不同任务可新建同名组，名称冲突时按回执中的实际名称联系。独立工作同批派发，按需设岗。满员时先等交付，确需增加同时在岗人数再申请扩编。回执的 completed 只表示运行结束；核对产物与证据后才能认定验收通过。优先保证各部门都有执行人员。派单工具会等到下级交付才返回，禁止轮询。收齐并验证之前不能宣称完成。派单失败需报告具体原因。':'',
    '不要用其他工具、脚本或新会话绕过委派限制。新指令与既有工作冲突时先报告。'
  ].filter(Boolean).join('\n')
}
const fields={
  name:'英文短名，字母开头，只用小写字母、数字和连字符，最多 24 字符',
  description:'简短工作名称，显示在组织结构中',
  goal:'具体目标、背景、上游输入与约束。新代理没有当前对话历史。',
  scope:'允许写入的文件或职责边界。只读时请写明只读。',
  deliverable:'需要交付的成果及位置',
  acceptance:'可复核的验收标准、检查步骤及应返回的证据'
}
export function assignment(args,mode,depth,fixed) {
  if(!args||Object.keys(args).some(k=>!Object.hasOwn(fields,k))) throw Error('禁止附加派单参数或改写档位')
  for(const key of Object.keys(fields)) if(typeof args[key]!=='string'||!args[key].trim()) throw Error('缺少任务字段 '+key)
  if(!/^[a-z][a-z0-9-]{0,23}$/.test(args.name))throw Error('请输入规范的英文短名')
  const {role,effort}=profile(mode,depth,fixed)
  return {role,effort, prompt:[
    '你是'+role+'，思考强度 '+effort+'。任务书如下。',
    '任务目标　'+args.goal,'职责边界　'+args.scope,'交付物　'+args.deliverable,'验收要求　'+args.acceptance,
    role==='部门负责人'?'按工作量用 assign_workgroups 提交平级工作组并复验。上级建议组数仅供参考，用户明确约束优先。没有第四级，若任务书要求工作组继续招人，改由你直接分成多个同级组。':role==='工作组'?'你是末级，禁止继续派单。工作量过大时请向部门负责人报告待拆范围，不擅自扩大写入范围。':'请亲自完成并自检。'
  ].join('\n')}
}
const properties=Object.fromEntries(Object.entries(fields).map(([k,description])=>[k,{type:'string',description}]))
const workgroupSchema={
  type:'object',additionalProperties:false,required:[...Object.keys(fields),'writes'],
  properties:{...properties,writes:{type:'array',items:{type:'string'},description:'独占写入的工作区相对路径，列明文件或专用目录。不能使用通配符，只读填空数组。'}}
}
const activePaths=new WeakMap()
function prepareJobs(args,fixed,owners){
  const {jobs,singleReason}=args??{}
  if(!Array.isArray(jobs)||jobs.length<1||jobs.length>MAX_BATCH||Object.keys(args).some(k=>!['jobs','singleReason','atomicChange'].includes(k)))
    throw Error('请提交 1 到 '+MAX_BATCH+' 组独立任务，不附加其他参数。')
  if(jobs.length===1&&(typeof singleReason!=='string'||!singleReason.trim()))
    throw Error('请先拆分可独立交付的模块，作为多个同级组一次提交。确实只能分一组时用 singleReason 说明依赖、规模或编制原因。')
  const names=new Set()
  return jobs.map(({writes,...job})=>{
    assignment(job,'company',2,fixed)
    if(names.has(job.name))throw Error('同批工作组不可重名 '+job.name)
    names.add(job.name)
    if(!Array.isArray(writes))throw Error('每组需提供 writes 路径数组，只读填 []。')
    for(const raw of writes){
      const p=typeof raw==='string'?raw.trim().replaceAll('\\','/').replace(/^(\.\/)+/,'').replace(/\/+$/,'').toLowerCase():''
      if(!p||/[:*?"<>|\x00-\x1f]/.test(p)||p.split('/').some(s=>!s||/[. ]$/.test(s)))
        throw Error('请提供不含通配符、越界或空路径段的工作区相对路径。')
      for(const [other,owner] of owners){
        if(owner!==job.name&&(p===other||p.startsWith(other+'/')||other.startsWith(p+'/')))
          throw Error('写入范围重叠 '+owner+' 和 '+job.name+'，共享部分请交给唯一负责人。')
      }
      owners.set(p,job.name)
    }
    job.scope+='\n'+(writes.length?'仅允许写入以下文件或专用目录，其他位置只读：'+writes.join('、'):'只读，不允许修改文件。')
    return job
  })
}
const prefix=mode=>mode==='company'?'co-':'tm-'
const locking=new Set()
async function lockLevels(ctx,agent,picks,signal){
  const fail=text=>({kind:'error',text})
  if(readFixed(agent.session)||locking.has(agent.id))return fail('本对话已锁定或正在保存，请新建对话调整档位。')
  if(picks.length!==3||picks.some(p=>!levels.includes(p)))return fail('按一级、二级、三级填写三档，例如 /workmode lock high high low')
  const idle=()=>agent.status==='idle'&&!ctx.subagents.capacityOf(agent).running
  if(!idle())return fail('请等待当前任务结束。')
  locking.add(agent.id)
  try{
    const route=agent.model.current()
    if(!route?.model || !route.provider)return fail('请先在输入框选择支持分档的模型，再锁定。')
    {
      const info=await ctx.llm.resolveModelInfo(route.provider,route.model,signal)
      const supported=info.reasoning?.efforts?.map(x=>x.id)??[]
      if(picks.some(p=>!supported.includes(p)))return fail('当前模型不支持所选档位，请换用支持这些档位的模型。')
    }
    const latest=agent.model.current()
    if(!idle()||readFixed(agent.session)||latest?.provider!==route.provider||latest?.model!==route.model)return fail('会话状态已变化，请刷新。')
    return {kind:'success',text:'本对话档位已锁定 · '+picks.join(' → ')}
  }catch{return fail('无法验证模型档位，未锁定。请检查当前模型是否可用。')}
  finally{locking.delete(agent.id)}
}
export function apply(ctx,{mode:initial}) {
  if(!Object.hasOwn(roles,initial))throw Error('工作模式未配置')
  attachDrain(ctx)
  ctx.on('subagent/end',()=>wakeQueue())
  ctx.on('tools/execute',async(exec,next)=>{
    if(exec.name!=='send_message'||!exec.agent)return next()
    const result=await deliver(ctx,exec,next,modeOf(exec.agent))
    if(exec.arguments.agent==='lead'&&depthOf(exec.agent)===1&&/扩编|跨部门/.test(exec.arguments.message))
      alertParent(ctx.subagents.rootOf(exec.agent),'部门申请协调，请查阅消息。确需扩编时用 request_staff。')
    return result
  })
  const modeOf=agent=>readMode(ctx.subagents.rootOf(agent).session,initial)
  const fixedOf=agent=>readFixed(ctx.subagents.rootOf(agent).session)
  const cap=mode=>Math.min(roles[mode].length-1,ctx.subagents.resolveMaxDepth())
  function pin(agent) {
    const current=agent.model.current()
    if(!current)return
    const {effort}=profile(modeOf(agent),depthOf(agent),fixedOf(agent))
    if(current.reasoningEffort!==effort) agent.model.select({...current,reasoningEffort:effort})
  }
  ctx.on('agent/status',({agent,status})=>{
    if(status==='running')pin(agent)
    if(status==='idle')patrol(ctx,agent,false)
  })
  ctx.on('agent/inbox/claimed',({agent})=>pin(agent))
  ctx.on('agent/pre-step',async ({agent,modelSelection},next)=>{
    beginDispatchStep(agent)
    advanced(agent)
    if(depthOf(agent)===1&&modeOf(agent)==='company')patrol(ctx,agent,true)
    const {effort}=profile(modeOf(agent),depthOf(agent),fixedOf(agent))
    if(modelSelection.reasoningEffort!==effort){
      pin(agent)
      throw Error('工作模式已恢复固定思考强度 '+effort+'，请重试本轮。')
    }
    return next()
  })
  ctx.systemPrompt.section({
    name:'workmodes:role',order:83,interpolate:false,
    text:({agent})=>agent?(isWatcher(ctx,agent)?watchPrompt:guidance(modeOf(agent),depthOf(agent),fixedOf(agent))):''
  })
  ctx.commands.register({
    definitionId:'dsh-workmodes',name:'workmode',description:'查看或切换当前对话的工作模式',
    input:{hint:'[个人 | 团队 | 公司 | lock high high low]'},
    handler:({agent,rawInput,signal})=>{
      if(depthOf(agent)!==0)return {kind:'error',text:'请从主对话切换工作模式。'}
      const arg=rawInput.trim().replace(/模式$/,'').toLowerCase()
      if(/^(plan|vote|notice) /.test(arg))return configure(ctx,agent,arg,signal)
      if(/^lock(?:\s|$)/.test(arg))return lockLevels(ctx,agent,arg.split(/\s+/).slice(1),signal)
      const mode=arg?Object.keys(modes).find(k=>k===arg||modes[k]===arg):modeOf(agent)
      if(!mode)return {kind:'error',text:'可选个人、团队或公司。'}
      if(arg && (agent.status!=='idle'||ctx.subagents.capacityOf(agent).running>0))return {kind:'error',text:'请等待当前工作和子代理结束后再切换。'}
      if(arg && cap(mode)<roles[mode].length-1)return {kind:'error',text:'请在 DSH 子代理设置中将最大递归深度提高到 '+(roles[mode].length-1)+'。'}
      return {kind:'success',text:'工作模式 · '+modes[mode]+'模式　'+roles[mode].map((r,i)=>r+' '+profile(mode,i,fixedOf(agent)).effort).join(' → ')}
    }
  })
  ctx.tools.guard(exec=>{
    if(!exec.agent)return
    if(isWatcher(ctx,exec.agent)&&exec.name!=='review_team')return '监工仅可提交巡检建议。'
    if(['subagent_fork','workflow','run_workflow'].includes(exec.name))return '请使用工作模式的 subagent 派单。'
    if(exec.name!=='send_message')return
    const mode=modeOf(exec.agent)
    const target=exec.arguments?.agent ?? ''
    if(mode==='solo'||(target!=='lead' && !target.startsWith(prefix(mode))))return '只能联系当前工作模式下的代理。'
  })
  const textOutput={schema:{type:'string'},render:(_,v)=>[{type:'text',text:v}]}
  ctx.tools.register({
    name:'wait_staff',host:'independent',description:'巡检提醒或协调结束后，等待并收齐原批次的结果，避免重复派单。',
    parameters:{type:'object',properties:{},additionalProperties:false},output:textOutput,
    isConcurrencySafe:()=>false,execute:(_,{agent})=>collect(agent)
  })
  ctx.tools.register({
    name:'review_team',host:'independent',description:'仅供监工提交本轮分工建议。跨部门或确需扩编时上报总经理。',
    parameters:{type:'object',properties:{advice:{type:'string'},escalate:{type:'boolean'}},required:['advice','escalate'],additionalProperties:false},
    output:textOutput,isConcurrencySafe:()=>false,async execute(args,{agent}){return report(ctx,agent,args)}
  })
  ctx.tools.register({
    name:'request_staff',host:'independent',description:'仅主代理可向用户申请新增 1 到 5 个下级名额。仅在确需扩编时说明任务、为何无法复用、增员收益，等待用户确认。',
    parameters:{type:'object',properties:{reason:{type:'string'},extra:{type:'integer',minimum:1,maximum:5}},required:['reason','extra'],additionalProperties:false},
    output:textOutput,isConcurrencySafe:()=>false,async execute(args,{agent,signal}){
      if(depthOf(agent)!==0||modeOf(agent)==='solo')throw Error('仅公司或团队主代理可申请扩编。')
      return requestStaff(ctx,agent,args,signal)
    }
  })
  ctx.tools.register({
    name:'staffing',host:'independent',description:'查看全会话编制、部门可规划组数及即时并发。建议组数仅供参考，空位不足可排队。',
    parameters:{type:'object',properties:{},additionalProperties:false},
    output:{schema:{type:'string'},render:(_,v)=>[{type:'text',text:v}]},
    isConcurrencySafe:()=>true,
    async execute(_,{agent,signal}){
      const mode=modeOf(agent),d=depthOf(agent)+1
      const b=await getBudget(ctx,agent,mode,d,signal)
      const info='在岗与排队 '+(b.people-1)+'/'+(b.limit-1)+' 人，排队 '+b.queued+'，历史空闲 '+b.history+' 人不占位，不含主代理，'+(mode==='company'&&readPlan(ctx.subagents.rootOf(agent).session).watch?'监工单独预留或在岗，':'')+'下级活动 '+b.active+'/'+b.parallel+'，预留 '+b.reserved+' 人。'
      if(mode==='company'&&d===2&&d<=cap(mode))return info+
        '本批最多可提交 '+b.plan+' 组，部门均分参考 '+b.share+' 组，按工作量增减。预留后即时估算 '+Math.min(b.plan,b.available)+' 组，空闲并发位可借用，其余排队。'+
        (b.plan?'用 assign_workgroups 一次提交，实际名额以启动时为准。':'暂时无空位，已有任务完成后会自动释放。')
      return info+'现在最多可新增直属下级 '+(d<=cap(mode)?b.available:0)+' 人。'
    }
  })
  ctx.tools.register({
    name:'assign_workgroups',host:'independent',
    description:'仅供公司部门负责人使用。先按可独立验收的工作量拆分，一次提交 2 到 4 个平级工作组，自动并发或排队并等齐返回。单组须说明原因。工作组无下级。',
    parameters:{type:'object',additionalProperties:false,required:['jobs'],properties:{
      jobs:{type:'array',items:workgroupSchema,minItems:1,maxItems:MAX_BATCH},
      atomicChange:{type:'boolean',description:'仅同一项不可分割的变更必须由一组跨多个路径完成时设为 true，须在 singleReason 说明具体依赖。'},
      singleReason:{type:'string',description:'只提交一组时必填，说明为何不可并拆。即时并发不足不是理由。'}
    }},
    output:{schema:{type:'string'},render:(_,v)=>[{type:'text',text:v}]},
    isConcurrencySafe:()=>false,
    async execute(args,opts){
      const {agent,signal}=opts
      if(modeOf(agent)!=='company'||depthOf(agent)!==1)throw Error('仅公司模式部门负责人可以创建工作组。')
      if(cap('company')<2)throw Error('请将 DSH 最大递归深度设为 2。')
      const root=ctx.subagents.rootOf(agent),owners=new Map()
      const jobs=prepareJobs(args,fixedOf(agent),owners)
      const b=await getBudget(ctx,agent,'company',2,signal)
      if(jobs.length>b.plan)throw Error('剩余名额只允许本批新增 '+b.plan+' 组。尚未启动，请调整分工或复用原组。')
      if(jobs.length===1 && b.plan>=2 && new Set(args.jobs[0].writes).size>=4 && args.atomicChange!==true)
        throw Error('单组承担了四个以上写入路径。请按独立交付物拆分为多个平级组，临时并发不足会排队。仅同一项不可分割的改动可设 atomicChange=true 并说明具体依赖。')
      const claims=activePaths.get(root)??new Set()
      for(const p of owners.keys())for(const other of claims){
        if(p===other||p.startsWith(other+'/')||other.startsWith(p+'/'))
          throw Error('与进行中的工作组写入范围重叠 '+other+'，请先等原任务结束，或改派独立范围。')
      }
      activePaths.set(root,claims)
      for(const p of owners.keys())claims.add(p)
      const rows=jobs.map((job,i)=>({name:job.name,label:job.description.slice(0,60),paths:args.jobs[i].writes.length}))
      const stop=monitor(ctx,agent,rows,signal)
      const batch=async()=>{
      const results=await Promise.allSettled(jobs.map((job,i)=>dispatch(job,opts,rows[i]).finally(()=>{
        rows[i].done=Date.now()
        for(const [p,owner] of owners)if(owner===job.name)claims.delete(p)
      })))
      signal.throwIfAborted()
      return results.map((r,i)=>r.status==='fulfilled'
        ? r.value.name+' · '+r.value.status+'\n'+r.value.summary
        : jobs[i].name+' · 派单异常，请先核对 list_agents，仅处理未完成项\n'+String(r.reason?.message||r.reason)
      ).join('\n\n')
      }
      return hold(agent,batch().finally(stop),text=>text)
    }
  })
  ctx.tools.register({
    name:'subagent',host:'independent',
    description:'总经理创建部门，团队负责人创建执行成员。同批调用可并行，等待下级交付并返回结果。公司部门负责人须改用 assign_workgroups。个人模式和末级禁止派单。',
    parameters:{type:'object',additionalProperties:false,required:Object.keys(fields),properties},
    output:{schema:{type:'object',required:['kind','name','status','summary'],properties:{kind:{type:'string'},name:{type:'string'},status:{type:'string'},summary:{type:'string'}},additionalProperties:false},
      render:(_,v)=>[{type:'text',text:v.name+' · '+v.status+'\n'+v.summary}],presentationMeta:(_,v)=>({kind:v.kind,name:v.name})},
    isConcurrencySafe:()=>true,
    async execute(args,opts){
      if(modeOf(opts.agent)==='company'&&depthOf(opts.agent)===1)
        throw Error('部门请改用 assign_workgroups 按工作量一次提交所有同级组。每组在原任务字段上补充 writes，只读填 []。')
      if(depthOf(opts.agent)===0&&modeOf(opts.agent)==='company')
        return hold(opts.agent,dispatch(args,opts),summary=>({kind:'activation',name:'co-'+args.name,status:'running',summary}))
      return dispatch(args,opts)
    }
  })
  async function dispatch(args,{agent:parent,signal},record){
      const mode=modeOf(parent),depth=depthOf(parent)+1,maxDepth=cap(mode)
      if(mode==='company'&&depth>2)throw Error('工作组禁止派单，公司没有第四级。请向部门负责人报告可拆分的任务，由其安排平级组。')
      if(depth>maxDepth)throw Error('当前层级禁止派单。若公司模式无法创建工作组，请检查宿主最大递归深度是否为 2。')
      const fixed=fixedOf(parent)
      const {effort,prompt}=assignment(args,mode,depth,fixed)
      const {provider,model}=parent.model.current()
      const child=await startMember(ctx,{
        provider:'spawn', name:(depth===1?prefix(mode):'')+args.name,
        label:args.description.slice(0,100),prompt:[{type:'text',text:prompt}],
        parent,signal,delivery:'caller',maxDepth,
        agentOptions:{provider,model,reasoningEffort:effort}
      },mode,depth)
      if(record)record.start=Date.now()
      if(record)track(child.childId,record)
      // An idle manager can be released before its workers. Hold this call until
      // the exact child settles, including on cancellation and teardown.
      const stop=()=>{void child.dispose().catch(()=>{})}
      signal.addEventListener('abort',stop,{once:true})
      if(signal.aborted)stop()
      try{
        const result=await child.result
        signal.throwIfAborted()
        const summary=(result.output||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n')
        return {kind:'activation',name:child.name,status:result.stopReason,
          summary:[summary,result.diagnostic].filter(Boolean).join('\n').slice(0,12000)||'无文本交付，请核对消息和产物。'}
      }finally{if(record)track(child.childId);signal.removeEventListener('abort',stop)}
  }
}
