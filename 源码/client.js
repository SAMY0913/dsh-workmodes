window.__ModuleLoader__.load({
  id:'dsh-workmodes',
  factory(require) {
    const react=require('react'),dom=require('react-dom')
    const R=react.useState?react:react.default,h=R.createElement
    const portal=dom.createPortal || dom.default.createPortal
    const modes={
      solo:{label:'个人',tip:'独立执行与自检',roles:['个人执行者'],jobs:['规划、执行、复核']},
      team:{label:'团队',tip:'分工并行，统一验收',roles:['团队负责人','执行成员'],jobs:['拆解任务、集成验收','完成任务并自检']},
      company:{label:'公司',tip:'逐级分工，逐级验收',roles:['总经理','部门负责人','工作组'],jobs:['创意、决策与最终审批','拆解任务、审核交付','执行任务、提交证据']}
    }
    const paths={
      solo:'M15.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5 20v-1a7 5 0 0 1 14 0v1',
      team:'M12 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM2.5 19v-1a6.5 4.5 0 0 1 13 0v1M15 5.2a3 3 0 0 1 0 5.7M17.5 14q4 1 4 5',
      company:'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
      lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
      tune:'M4 6h4m4 0h8M4 17h8m4 0h4M8 4h4v4H8zM12 15h4v4h-4z',
      down:'m6 9 6 6 6-6',close:'m6 6 12 12M6 18 18 6',check:'m5 12 4 4L19 6',refresh:'M20 10a8 8 0 1 0-.5 6M20 4v6h-6'
    }
    const icon=(id,size=16)=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:paths[id]}))
    const css=`
    .wm-panel,.wm-seat{--wm-ink:var(--dsw-alias-label-primary,CanvasText);--wm-sub:var(--dsw-alias-label-secondary,GrayText);--wm-line:var(--dsw-alias-border-l1,#8883);--wm-blue:var(--dsw-alias-state-business-primary,#4d78ed);--wm-tint:color-mix(in srgb,var(--wm-blue) 10%,transparent);font-family:inherit;color:var(--wm-ink);box-sizing:border-box;line-height:1.5}
    .wm-panel *{box-sizing:border-box}
    .wm-seat,.wm-panel button{appearance:none;display:inline-flex;justify-content:center;align-items:center;gap:5px;font:inherit;font-size:12px;border:0;color:inherit;background:none;cursor:pointer;border-radius:8px;padding:5px;transition:background .12s}
    .wm-seat{height:27px;white-space:nowrap;padding:0 7px;color:var(--wm-ink);font-size:13px;border-radius:14px}
    .wm-seat[aria-expanded=true],.wm-seat:hover,.wm-panel button:hover{background:color-mix(in srgb,var(--wm-ink) 6%,transparent)}
    .wm-seat svg:first-child{color:var(--wm-blue)}
    .wm-seat:focus-visible,.wm-panel button:focus-visible{outline:2px solid var(--wm-blue);outline-offset:2px}
    .wm-panel{position:fixed;z-index:100000;max-width:calc(100vw - 20px);width:336px;overflow:auto;overscroll-behavior:contain;background:var(--dsw-alias-bg-layer-1,Canvas);box-shadow:0 6px 30px #00000018,0 1px 5px #0000000b;border:1px solid var(--wm-line);border-radius:16px;padding:14px 15px 13px;font-size:13px}
    .wm-head,.wm-foot,.wm-row,.wm-track,.wm-top{display:flex;align-items:center;gap:7px}
    .wm-head{justify-content:space-between;margin-bottom:11px;font-size:14px;font-weight:600}
    .wm-head button{color:var(--wm-sub)}
    .wm-track{gap:6px}
    .wm-track button{flex:1;gap:6px;height:39px;font-size:13px;border:1px solid var(--wm-line);border-radius:10px;font-weight:500}
    .wm-track button[aria-pressed=true]{background:var(--wm-tint);border-color:color-mix(in srgb,var(--wm-blue) 42%,transparent);color:var(--wm-blue);font-weight:600}
    .wm-track button:disabled{cursor:default;opacity:.58}
    .wm-top{font-size:12px;margin:14px 0 6px;color:var(--wm-sub);justify-content:space-between}
    .wm-row{position:relative;min-height:42px;gap:9px;padding:5px 0}
    .wm-row[data-depth]:before{content:"";position:absolute;left:-15px;top:-7px;height:29px;width:11px;border:solid var(--wm-line);border-width:0 0 1.5px 1.5px;border-radius:0 0 0 6px}
    .wm-symbol{display:grid;place-items:center;height:29px;flex:0 0 29px;border-radius:9px;background:var(--dsw-alias-bg-layer-2,#8881);color:var(--wm-sub)}
    .wm-row:first-child .wm-symbol{color:var(--wm-blue);background:var(--wm-tint)}
    .wm-main{flex:1;min-width:0;font-weight:500;font-size:13px}
    .wm-note,.wm-foot,.wm-tag{font-size:11.5px;color:var(--wm-sub);font-weight:400}
    .wm-note{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .wm-tag{font:500 11.5px/18px ui-monospace,Consolas,monospace;border:1px solid var(--wm-line);border-radius:6px;padding:0 6px}
    .wm-foot{border-top:1px solid var(--wm-line);margin-top:10px;padding-top:11px;gap:6px}
    .wm-dot{width:6px;height:6px;border-radius:50%;background:var(--wm-blue);flex:none}
    .wm-errors{color:var(--dsw-alias-label-error,#d76739);font-size:12px;margin:9px 0 0}
    .wm-live{border-top:1px solid var(--wm-line);margin-top:9px;padding-top:4px}
    .wm-live .wm-row{min-height:26px;padding:3px 0}
    .wm-live .wm-dot[data-idle=true]{background:var(--wm-sub);opacity:.45}
    .wm-panel{width:356px}
    .wm-options{border-top:1px solid var(--wm-line);margin-top:10px;padding-top:8px}
    .wm-options button.wm-config,.wm-options button.wm-save{width:100%;font-size:12.5px;padding:7px 9px;font-weight:500;background:var(--wm-tint);color:var(--wm-blue)}
    .wm-panel .wm-save:disabled{opacity:.5;cursor:default}
    .wm-options .wm-config:hover,.wm-options .wm-save:hover{background:color-mix(in srgb,var(--wm-blue) 17%,transparent)}
    .wm-muted{font-size:11.5px;color:var(--wm-sub);margin:6px 0;line-height:1.6}
    .wm-tier{display:flex;align-items:center;gap:7px;margin:7px 0}
    .wm-tier>span{min-width:32px;font-size:12px}
    .wm-choices{display:flex;flex:1;border-radius:9px;background:var(--dsw-alias-bg-layer-2,#8881);padding:3px}
    .wm-choices button{flex:1;padding:4px 0;font-size:12px;color:var(--wm-sub)}
    .wm-choices button[aria-pressed=true]{background:var(--dsw-alias-bg-layer-1,Canvas);color:var(--wm-blue);font-weight:600;box-shadow:0 1px 3px #0002}
    .wm-warning{font-size:12px;color:var(--dsw-alias-state-error-primary,#b85d25);margin:8px 0}
    .wm-fixed{display:flex;align-items:center;gap:5px;color:var(--wm-sub);font-size:12px;padding:3px 0}
    .wm-panel .wm-plan-btn{font-weight:500;color:var(--wm-blue);background:var(--wm-tint);padding:3px 8px}
    .wm-plan-btn:disabled{opacity:.5;cursor:default}
    .wm-panel .wm-range{display:block;width:100%;accent-color:var(--wm-blue);margin:12px 0;cursor:pointer}
    .wm-panel .wm-request{border-radius:11px;padding:11px;background:var(--wm-tint);font-size:12px;overflow-wrap:anywhere;margin-bottom:10px}
    .wm-seat .wm-badge{background:#e68031;color:white;border-radius:8px;font-size:11px;padding:1px 5px;display:inline-block}
    .wm-people{display:grid;gap:3px;margin:7px 0}
    .wm-people i{height:4px;border-radius:4px;background:var(--wm-line)}
    .wm-people i[data-used=true]{background:var(--wm-blue)}
    .wm-people i[data-reserved=true]{background:color-mix(in srgb,var(--wm-blue) 35%,transparent)}
    .wm-past summary{cursor:pointer;font-size:12px;color:var(--wm-sub);padding:6px 0}
    .wm-past .wm-history{max-height:170px;overflow:auto;padding-right:4px}
    .wm-past .wm-row{color:var(--wm-sub)}
    @media(max-width:540px){.wm-seat span,.wm-seat svg:last-child{display:none}.wm-panel{padding:12px}}
    `
    function Seat({sessionId,useSessions,useSessionStatus,execute,refresh}){
      const preset=useSessions(s=>s.byId[sessionId]?.projectionValues?.agentPreset)
      const origin=useSessions(s=>s.byId[sessionId]?.origin)
      if(typeof preset!=='string'||!Object.hasOwn(modes,preset.slice(3))||!preset.startsWith('wm-')||origin==='subagent')return null
      return h(Control,{key:sessionId,sessionId,useSessions,useSessionStatus,execute,refresh,initial:preset.slice(3)})
    }
    function Control({sessionId:id,useSessions,useSessionStatus,execute,refresh,initial}){
      const [open,setOpen]=R.useState(false),[busy,setBusy]=R.useState(false),[error,setError]=R.useState('')
      const [draft,setDraft]=R.useState(null),[confirm,setConfirm]=R.useState(false)
      const fixed=useSessions(s=>s.byId[id]?.projectionValues?.workmodesLevels)
      const details=useSessions(s=>s.projectionsBySession?.[id]?.values?.workmodesLevels)
      const chosen=fixed||details
      const planA=useSessions(s=>s.byId[id]?.projectionValues?.workmodesPlan)
      const planB=useSessions(s=>s.projectionsBySession?.[id]?.values?.workmodesPlan)
      const plan=planA||planB||{limit:12,parallel:8,watch:true}
      const [config,setConfig]=R.useState(null),[approval,setApproval]=R.useState(''),[now,setNow]=R.useState(Date.now)
      const ticket=plan.ticket?.expires>now?plan.ticket:null
      R.useEffect(()=>{
        if(!plan.ticket)return
        setNow(Date.now())
        const timer=setInterval(()=>setNow(Date.now()),1000)
        return ()=>clearInterval(timer)
      },[plan.ticket?.id])
      const button=R.useRef(null),panel=R.useRef(null)
      const saved=useSessions(s=>s.byId[id]?.projectionValues?.workmodesV1)
      const detailed=useSessions(s=>s.projectionsBySession?.[id]?.values?.workmodesV1)
      const mode=saved||detailed||initial, current=modes[mode]||modes[initial]
      const statuses=useSessionStatus?.(s=>s)
      const rootRunning=useSessions(s=>s.byId[id]?.running===true)
      const running=statuses?.get?.(id)?.running??rootRunning
      const projections=useSessions(s=>open?s.projectionsBySession:null)
      const summaries=useSessions(s=>open?s.byId:null)
      const tree=[]
      const children=parent=>projections?.[parent]?.values?.subagentCatalog||[]
      for(const first of children(id)){
        if(mode==='solo'||!(mode==='company'&&first.name==='wm-watch')&&!first.name?.startsWith(mode==='company'?'co-':'tm-'))continue
        tree.push([first,1])
        if(mode==='company')for(const child of children(first.id))tree.push([child,2])
      }
      const all=children(id)
      const missing=all.some(a=>a.name?.startsWith('co-')&&!projections?.[a.id]?.values?.subagentCatalog)
      const working=([a])=>statuses?.get?.(a.id)?.running??summaries?.[a.id]?.running??false
      const live=tree.filter(working),active=live.length
      const monitorReserved=mode==='company'&&plan.watch&&!live.some(([a])=>a.name==='wm-watch')
      const past=tree.filter(entry=>!working(entry)&&!(monitorReserved&&entry[0].name==='wm-watch'))
      const member=([a,d])=>h('div',{className:'wm-row',key:a.id,style:{marginLeft:16*(d-1)}},
        h('span',{className:'wm-dot','data-idle':!working([a])}),h('span',{className:'wm-note',style:{flex:1,color:'inherit'},title:a.name},a.label||a.name),
        h('span',{className:'wm-note'},working([a])?'工作中':'已释放'))
      const locked=running||active>0
      const update=()=>refresh(id).catch(()=>setError('暂时无法刷新组织结构。'))
      R.useEffect(()=>{if(open)update()},[open,id])
      R.useLayoutEffect(()=>{
        if(!open)return
        const el=panel.current,anchor=button.current,doc=anchor.ownerDocument,win=doc.defaultView
        const place=()=>{
          const a=anchor.getBoundingClientRect(),above=a.top>win.innerHeight-a.bottom
          el.style.maxHeight=Math.max(100,(above?a.top:win.innerHeight-a.bottom)-18)+'px'
          el.style.left=Math.max(10,Math.min(a.left,win.innerWidth-el.offsetWidth-10))+'px'
          el.style.top=(above?Math.max(8,a.top-el.offsetHeight-7):a.bottom+7)+'px'
        }
        const close=e=>{if(!el.contains(e.target)&&!anchor.contains(e.target))setOpen(false)}
        const esc=e=>{if(e.key==='Escape'){e.stopPropagation();setOpen(false);anchor.focus()}}
        place()
        el.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
        const observer=new ResizeObserver(place);observer.observe(el)
        doc.addEventListener('pointerdown',close,true);doc.addEventListener('keydown',esc,true)
        win.addEventListener('resize',place);win.addEventListener('scroll',place,true)
        return ()=>{observer.disconnect();doc.removeEventListener('pointerdown',close,true);doc.removeEventListener('keydown',esc,true);win.removeEventListener('resize',place);win.removeEventListener('scroll',place,true)}
      },[open])
      async function pick(key){
        if(busy||locked||key===mode)return
        setBusy(true);setError('')
        try{await execute(id,key);await refresh(id)}
        catch(err){setError(err.message||'切换失败，请稍后重试。')}
        finally{setBusy(false)}
      }
      const efforts=chosen||(mode==='team'?['high','low','low']:['high','high','low'])
      const pretty=x=>x[0].toUpperCase()+x.slice(1)
      async function save(){
        if(locked||busy||chosen||!draft)return
        if(!confirm){setConfirm(true);return}
        setBusy(true);setError('')
        try{await execute(id,'lock '+draft.join(' '));await refresh(id);setDraft(null)}
        catch(e){setError(e.message||'锁定失败，请重试。')}
        finally{setBusy(false);setConfirm(false)}
      }
      const options=h('div',{className:'wm-options'},chosen?
        h('div',{className:'wm-fixed',title:'需新建对话才能改档'},icon('lock',14),'本对话已锁定',h('span',{style:{marginLeft:'auto'}},chosen.map(pretty).join(' → '))):
        !draft?h('button',{type:'button',className:'wm-config',disabled:busy||locked,onClick:()=>{setDraft(efforts.slice());setConfirm(false);setError('')}},icon('tune',15),'设置各级思考强度'):
        h(R.Fragment,null,
          h('div',{className:'wm-top',style:{marginTop:0}},h('span',null,'按层级设置 · 三种模式共用'),h('button',{type:'button',disabled:busy,onClick:()=>{setDraft(null);setError('')}},'取消')),
          ...draft.map((value,i)=>h('div',{className:'wm-tier',key:i},
            h('span',null,['一级','二级','三级'][i]),
            h('div',{className:'wm-choices',role:'group','aria-label':['一级','二级','三级'][i]+'思考强度'},...['off','low','high','max'].map(x=>
              h('button',{key:x,type:'button','aria-pressed':value===x,disabled:busy||locked,onClick:()=>{setDraft(draft.map((e,j)=>j===i?x:e));setConfirm(false);setError('')}},pretty(x)))))),
          draft.includes('max')&&h('div',{className:'wm-warning'},'Max 成本较高，同层每位成员都会使用此档。'),
          h('div',{className:'wm-muted'},'锁定后，切换模式、返工和重开本对话均保留这三个档位。改档需新建对话。'),
          h('button',{className:'wm-save',type:'button',disabled:busy||locked,onClick:save},icon('lock',14),confirm?'确认锁定 · '+draft.map(pretty).join(' / '):'锁定本对话档位')))
      const label=current.label+'模式'
      const action=async(key,needsConfirm=false)=>{
        if(busy)return
        if(needsConfirm&&approval!==key){setApproval(key);return}
        setBusy(true);setError('')
        try{await execute(id,key+(needsConfirm?' confirm':''));await refresh(id);setConfig(null)}
        catch(e){setError(e.message||'更新失败')}
        finally{setApproval('');setBusy(false)}
      }
      const edit=changes=>{setApproval('');setConfig({...config,...changes})}
      const vote=n=>{
        const key='vote '+ticket.id+' '+n,high=n>0&&plan.limit+n>20
        return h('button',{className:n?'wm-plan-btn':'',key:n,type:'button',disabled:busy,onClick:()=>action(key,high)},
          !n?'维持上限':approval===key?'确认至 '+(plan.limit+n)+' 名':'批准 +'+n)
      }
      const request=ticket&&h('div',{className:'wm-request',role:'status'},
        h('b',null,'申请扩编　'+plan.limit+' → '+(plan.limit+ticket.extra)+' 名'),
        h('div',{style:{marginTop:4}},ticket.reason),
        h('div',{className:'wm-warning'},(plan.limit+ticket.extra>20?'超过 20 名，需再次确认。':'')+'将增加 Token 消耗。'),
        h('div',{className:'wm-row',style:{flexWrap:'wrap',gap:4}},vote(0),ticket.extra>1&&vote(1),vote(ticket.extra)),
        h('div',{className:'wm-muted'},'剩余 '+Math.ceil((ticket.expires-now)/1000)+' 秒，超时维持上限。'))
      const teamConfig=config&&h('div',{className:'wm-options'},
        h('div',{className:'wm-head'},'子代理上限 · '+config.limit+' 名',h('button',{type:'button',disabled:busy,onClick:()=>setConfig(null)},'取消')),
        h('div',{className:'wm-choices'},...[5,12,16,20,25].map(n=>h('button',{type:'button',key:n,'aria-pressed':config.limit===n,onClick:()=>edit({limit:n})},n+' 名'))),
        h('input',{className:'wm-range',type:'range',min:5,max:25,step:1,value:config.limit,'aria-label':'子代理上限',onChange:e=>edit({limit:Number(e.target.value)})}),
        h('div',{className:'wm-tier'},h('span',null,'并发上限'),h('div',{className:'wm-choices'},...[8,10,12].map(n=>h('button',{key:n,type:'button','aria-pressed':config.parallel===n,onClick:()=>edit({parallel:n})},n)))),
        h('div',{className:'wm-tier'},h('span',null,'公司监工'),h('div',{className:'wm-choices'},...[true,false].map(v=>h('button',{type:'button',key:String(v),'aria-pressed':config.watch===v,onClick:()=>edit({watch:v})},v?'按需唤醒':'关闭')))),
        h('div',{className:'wm-muted'},'不含主代理，完工自动释放，排队任务占位。'+(config.watch?'公司模式保留 1 名监工，沿用二级档位，每分钟本地巡检。':'')+'实际并发受 DSH 设置限制。'),
        config.limit>20&&h('div',{className:'wm-warning'},'高消耗 · 超过 20 名将增加 Token 用量，不保证提速。'+(approval?'确实需要更多代理吗？':'')),
        h('button',{type:'button',className:'wm-save',disabled:busy||locked,onClick:()=>action('plan '+config.limit+' '+config.parallel+' '+(config.watch?'on':'off'),config.limit>20)},approval?'确认启用 '+config.limit+' 名':'保存本对话设置'))
      const summary=h('div',{className:'wm-live'},
        h('div',{className:'wm-top',style:{marginTop:5}},h('span',null,'工作中 · '+(missing?'至少 ':'')+active+' / '+plan.limit+' 名'),
        h('button',{type:'button',className:'wm-plan-btn',disabled:busy||locked||!!ticket,onClick:()=>{setApproval('');setConfig({...plan})}},icon('tune',13),'人数与监工')),
        h('div',{className:'wm-people',style:{gridTemplateColumns:'repeat('+plan.limit+',1fr)'},'aria-hidden':true},...Array.from({length:plan.limit},(_,i)=>h('i',{key:i,'data-used':i<active,'data-reserved':monitorReserved&&i===active}))),
        h('div',{className:'wm-muted'},'并发上限 '+Math.min(plan.parallel,plan.host||plan.parallel)+(plan.host&&plan.host<plan.parallel?'（DSH 限制，已选 '+plan.parallel+'）':plan.host?'':'（受 DSH 限制）'),
        mode==='company'?(plan.watch?(monitorReserved?' · 监工预留 1 名':' · 监工工作中'):' · 监工已关闭'):'',' · 完工自动释放'))

      const seat=h('button',{type:'button',className:'wm-seat',ref:button,title:'工作模式 · '+label,'aria-label':'工作模式 · '+label,'aria-expanded':open,'aria-haspopup':'dialog',onClick:()=>{setError('');setDraft(null);setConfig(null);setApproval('');setConfirm(false);setOpen(!open)}},icon(mode),h('span',null,current.label),ticket&&h('span',{className:'wm-badge'},'扩编待确认'),icon('down',12))
      const box=open&&h('section',{ref:panel,role:'dialog','aria-label':'工作模式',className:'wm-panel'},
        h('div',{className:'wm-head'},'工作模式',h('button',{type:'button','aria-label':'关闭',onClick:()=>{setOpen(false);button.current.focus()}},icon('close'))),
        request,
        h('div',{className:'wm-track'},...Object.entries(modes).map(([key,m])=>h('button',{type:'button',key,title:m.tip,'aria-pressed':key===mode,disabled:busy||!!draft||!!config||locked&&key!==mode,onClick:()=>pick(key)},icon(key,17),m.label))),
        !config&&!ticket&&h('div',{className:'wm-top'},h('span',null,current.tip),h('span',null,chosen?'已锁定档位':draft?'设置预览':'当前档位')),
        !config&&!ticket&&h('div',null,...current.roles.map((role,i)=>h('div',{className:'wm-row',key:role,'data-depth':i||undefined,style:{marginLeft:i*28}},
          h('div',{className:'wm-symbol'},icon(['solo','team','company'][current.roles.length-1-i])),
          h('div',{className:'wm-main'},role,h('div',{className:'wm-note'},current.jobs[i])),
          h('span',{className:'wm-tag'},pretty((draft||efforts)[i]))))),
        !config&&!ticket&&options,
        !ticket&&(config?teamConfig:!draft&&summary),
        !config&&!ticket&&!draft&&tree.length>0&&h('div',{className:'wm-live'},
          h('div',{className:'wm-top',style:{marginTop:2}},h('span',null,active?'当前分工 · 排队任务另占名额':'当前没有下级在执行任务'),h('button',{type:'button',title:'刷新成员','aria-label':'刷新成员',onClick:update},icon('refresh',14))),
          ...live.map(member),
          past.length>0&&h('details',{className:'wm-past'},h('summary',null,'历史成员 · '+past.length+' 名 · 不占名额'),
            h('div',{className:'wm-history'},...past.map(member)))),
        h('div',{className:'wm-foot','aria-live':'polite'},h('span',{className:'wm-dot'}),busy?'正在保存…':locked?'正在执行任务，结束后可以切换':label+' · 仅当前对话生效'),
        error&&h('p',{className:'wm-errors',role:'alert'},error))
      return h(R.Fragment,null,h('style',null,css),seat,open&&portal(box,button.current.ownerDocument.body))
    }
    function Header({sessionId,useSessions}){
      const current=useSessions(s=>s.byId[sessionId]?.projectionValues)
      const key=current?.workmodesV1
      if(!modes[key]||!current?.agentPreset?.startsWith('wm-')||current.agentPreset==='wm-'+key)return null
      return h('span',{style:{fontSize:12,color:'var(--dsw-alias-state-business-primary)',whiteSpace:'nowrap'},title:'原生预设为启动模式，输入框旁可切换当前模式'},'→ 当前'+modes[key].label+'模式')
    }
    function apply(ctx){
      const execute=async(id,key)=>{
        const r=await ctx.remote.commands.execute(id,'/workmode '+key,[])
        if(!r.ok)throw Error(r.error.message)
        const result=r.value?.result
        if(result?.kind!=='success')throw Error(result?.text||'当前会话尚未加载工作模式。')
      }
      const refresh=async id=>{
        await ctx.sessions.refreshProjections(id)
        const entries=ctx.sessions.list.getSnapshot().projectionsBySession[id]?.values?.subagentCatalog||[]
        await Promise.allSettled(entries.filter(e=>e.name?.startsWith('co-')).map(e=>ctx.sessions.refreshProjections(e.id)))
      }
      ctx.effect(()=>ctx.slots.inject('conversation.session.header.actions',()=>ctx.slots.register({
        name:'conversation.session.header.actions',id:'workmodes-current',order:-9
      },Header)),'workmodes: current label')
      ctx.effect(()=>ctx.slots.inject('conversation.input.left',()=>ctx.slots.register({
        name:'conversation.input.left',id:'workmodes',order:6,inject:()=>({execute,refresh})
      },Seat)),'workmodes: session switch')
    }
    return {inject:['slots','sessions','remote','remote.commands'],apply}
  }
})
