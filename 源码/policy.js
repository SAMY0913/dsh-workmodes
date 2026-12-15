import { modes, readMode } from './index.js'
export const name = 'workmodes-policy'
export const inject = ['subagents','tools','commands','systemPrompt']
export const roles = {
  solo:['个人执行者'],
  team:['团队负责人','执行成员'],
  company:['总经理','部门负责人','工作组']
}
const duties = {
  个人执行者:'亲自规划、执行、检查并交付。禁止委派。',
  团队负责人:'明确目标、接口和验收标准，把可独立完成的任务分给执行成员。负责集成和复验。',
  执行成员:'按任务书执行并自检。遇到依赖或越界事项向负责人报告。不得继续派单。',
  总经理:'负责创意、目标、技术决策、部门组建、资源协调与最终审批。收到实施任务时，先用 subagent 创建所需部门，明确要求部门派出工作组，再核对真实层级。共享文件指定唯一负责人。审核真实产物与测试结果，集成后亲自复验，再向用户报告。',
  部门负责人:'把部门交付物拆为有明确边界的工作包。实施时必须用 subagent 派出至少一个工作组，等齐、核验并汇总。未达标时用 send_message 找原组返工。不得将个人推测当作小组交付。',
  工作组:'亲自执行任务书中的工作，限于分配范围，完成自检。禁止继续委派。'
}
export function depthOf(agent) {
  return Math.max(agent.options?.subagentDepth ?? 0, agent.session.header.delegationDepth ?? 0)
}
export function profile(mode, depth) {
  const role=roles[mode]?.[depth]
  if(typeof role!=='string') throw Error('此模式不允许继续派单')
  return {role,effort:depth>0 && depth===roles[mode].length-1?'low':'high'}
}
export function guidance(mode,depth) {
  const {role,effort}=profile(mode,depth)
  return [
    modes[mode]+'模式 · '+roles[mode].join(' → ')+'。你的身份是'+role+'，固定思考强度 '+effort+'。',
    duties[role],
    depth?'以直属上级的任务书为目标。交付时向直属上级发送成果位置、执行证据、验收结论、未决风险。':'以用户最新授权的任务为目标。仅咨询时直接讨论。只有用户决定重大取舍、外发、付费及不可逆操作。内部审批只负责质量。',
    depth<roles[mode].length-1?'独立工作同批派发，按需设岗。回执的 completed 只表示运行结束；核对产物与证据后才能认定验收通过。先查 list_agents 的可用名额，为每个部门预留执行名额。派单工具会等到下级交付才返回，禁止轮询。收齐并验证之前不能宣称完成。派单失败需报告具体原因。':'',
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
export function assignment(args,mode,depth) {
  if(!args||Object.keys(args).some(k=>!Object.hasOwn(fields,k))) throw Error('禁止附加派单参数或改写档位')
  for(const key of Object.keys(fields)) if(typeof args[key]!=='string'||!args[key].trim()) throw Error('缺少任务字段 '+key)
  if(!/^[a-z][a-z0-9-]{0,23}$/.test(args.name))throw Error('请输入规范的英文短名')
  const {role,effort}=profile(mode,depth)
  return {role,effort, prompt:[
    '你是'+role+'，思考强度 '+effort+'。任务书如下。',
    '任务目标　'+args.goal,'职责边界　'+args.scope,'交付物　'+args.deliverable,'验收要求　'+args.acceptance,
    role==='部门负责人'?'请按此范围派出工作组并复验。':'请亲自完成并自检。'
  ].join('\n')}
}
const prefix=mode=>mode==='company'?'co-':'tm-'
export function apply(ctx,{mode:initial}) {
  if(!Object.hasOwn(roles,initial))throw Error('工作模式未配置')
  const modeOf=agent=>readMode(ctx.subagents.rootOf(agent).session,initial)
  const cap=mode=>Math.min(roles[mode].length-1,ctx.subagents.resolveMaxDepth())
  function pin(agent) {
    const current=agent.model.current()
    if(!current)return
    const {effort}=profile(modeOf(agent),depthOf(agent))
    if(current.reasoningEffort!==effort) agent.model.select({...current,reasoningEffort:effort})
  }
  ctx.on('agent/status',({agent,status})=>{if(status==='running')pin(agent)})
  ctx.on('agent/inbox/claimed',({agent})=>pin(agent))
  ctx.on('agent/pre-step',async ({agent,modelSelection},next)=>{
    const {effort}=profile(modeOf(agent),depthOf(agent))
    if(modelSelection.reasoningEffort!==effort){
      pin(agent)
      throw Error('工作模式已恢复固定思考强度 '+effort+'，请重试本轮。')
    }
    return next()
  })
  ctx.systemPrompt.section({
    name:'workmodes:role',order:83,interpolate:false,
    text:({agent})=>agent?guidance(modeOf(agent),depthOf(agent)):''
  })
  ctx.commands.register({
    definitionId:'dsh-workmodes',name:'workmode',description:'查看或切换当前对话的工作模式',
    input:{hint:'[个人 | 团队 | 公司]'},
    handler:({agent,rawInput})=>{
      if(depthOf(agent)!==0)return {kind:'error',text:'请从主对话切换工作模式。'}
      const arg=rawInput.trim().replace(/模式$/,'').toLowerCase()
      const mode=arg?Object.keys(modes).find(k=>k===arg||modes[k]===arg):modeOf(agent)
      if(!mode)return {kind:'error',text:'可选个人、团队或公司。'}
      if(arg && (agent.status!=='idle'||ctx.subagents.capacityOf(agent).running>0))return {kind:'error',text:'请等待当前工作和子代理结束后再切换。'}
      if(arg && cap(mode)<roles[mode].length-1)return {kind:'error',text:'请在 DSH 子代理设置中将最大递归深度提高到 '+(roles[mode].length-1)+'。'}
      return {kind:'success',text:'工作模式 · '+modes[mode]+'模式　'+roles[mode].map((r,i)=>r+' '+profile(mode,i).effort).join(' → ')}
    }
  })
  ctx.tools.guard(exec=>{
    if(!exec.agent)return
    if(['subagent_fork','workflow','run_workflow'].includes(exec.name))return '请使用工作模式的 subagent 派单。'
    if(exec.name!=='send_message')return
    const mode=modeOf(exec.agent)
    const target=exec.arguments?.agent ?? ''
    if(mode==='solo'||(target!=='lead' && !target.startsWith(prefix(mode))))return '只能联系当前工作模式下的代理。'
  })
  ctx.tools.register({
    name:'subagent',host:'independent',
    description:'按当前层级创建直属下级。总经理只能创建部门，部门只能创建工作组，团队负责人只能创建执行成员。个人模式和末级禁止派单。同批调用可并行，等待下级交付并返回结果。',
    parameters:{type:'object',additionalProperties:false,required:Object.keys(fields),
      properties:Object.fromEntries(Object.entries(fields).map(([k,description])=>[k,{type:'string',description}]))},
    output:{schema:{type:'object',required:['kind','name','status','summary'],properties:{kind:{type:'string'},name:{type:'string'},status:{type:'string'},summary:{type:'string'}},additionalProperties:false},
      render:(_,v)=>[{type:'text',text:v.name+' · '+v.status+'\n'+v.summary}],presentationMeta:(_,v)=>({kind:v.kind,name:v.name})},
    isConcurrencySafe:()=>true,
    async execute(args,{agent:parent,signal}){
      const mode=modeOf(parent),depth=depthOf(parent)+1,maxDepth=cap(mode)
      if(depth>maxDepth)throw Error('当前层级禁止派单。若公司模式无法创建工作组，请检查宿主最大递归深度是否为 2。')
      const {running,limit}=ctx.subagents.capacityOf(parent)
      if(running>=limit || (mode==='company' && depth===1 && running>=Math.floor(limit/2)))
        throw Error('剩余名额不足，需为工作组预留名额。请分批执行。')
      const {effort,prompt}=assignment(args,mode,depth)
      const {provider,model}=parent.model.current()
      const child=await ctx.subagents.startActivation({
        provider:'spawn', name:(depth===1?prefix(mode):'')+args.name,
        label:args.description.slice(0,100),prompt:[{type:'text',text:prompt}],
        parent,signal,delivery:'caller',maxDepth,
        agentOptions:{provider,model,reasoningEffort:effort}
      })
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
      }finally{signal.removeEventListener('abort',stop)}
    }
  })
}
