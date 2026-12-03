/* Civic Lens: team console (laptop). Every action goes through a passcode-checked database function. */
const root=document.getElementById('root');
const chip=(t,c='')=>`<span class="chip ${c}">${esc(t)}</span>`;
const dots=st=>{const n=STAGES.indexOf(st);return `<span class="dots" aria-label="Stage: ${STAGE_NAME[st]}">${[1,2,3,4].map(i=>`<span class="dot${i<=n?' on':''}"></span>`).join('')}</span> <b class="xs">${STAGE_NAME[st]}</b>`};
const personaTitle=p=>p&&p.path&&PATHS[p.path]?(PATHS[p.path].personas.find(x=>x.id===p.persona)?.title||''):'';

const SESSION=DB.session;
let PASS=sessionStorage.getItem('clpass')||'';
let D=null,tab='session',armed='',armT=null,msg='',msgT=null,busy=false,authed=false,loadErr='',override='auto',ver=0;
const E={sum:{},note:{},reset:''};
const call=(fn,a)=>DB.rpc(fn,{p_pass:PASS,p_code:SESSION,...(a||{})});
const flash=m=>{msg=m;render(true);clearTimeout(msgT);msgT=setTimeout(()=>{msg='';render(true)},3200)};
const students=()=>(D?.participants||[]).filter(p=>p.kind==='student');
const pById=id=>(D?.participants||[]).find(p=>p.id===id);
const stageOf=d=>(D?.stages||[]).find(s=>s.decision_id===d)?.stage||'draft';
const presence=id=>(D?.presence||[]).find(x=>x.participant_id===id);
const online=id=>{const p=presence(id);return p&&Date.now()-new Date(p.last_seen).getTime()<45000};
const pname=id=>pById(id)?.name||'?';
const testerUrl=()=>new URL('./?s='+encodeURIComponent(SESSION),location.href).href;
function plan(n,ov){let r=null;if(ov!=='auto')r=+ov;else{let best=1e9;for(let i=1;i<=5;i++){if(i>=n)continue;const g=(n-i)/i,sc=Math.abs(g-4)+((n-i)%i===0?0:.5);if(sc<=best){best=sc;r=i}}}
 if(!r)return null;r=Math.max(1,Math.min(r,n-1,5));return{r,g:(n-r)/r}}
function tally(d){const vs=(D?.votes||[]).filter(v=>v.decision_id===d);const by={};vs.forEach(v=>by[v.participant_id]=v.choice);
 const rv={};(D?.rep_votes||[]).filter(v=>v.decision_id===d).forEach(v=>rv[v.rep_id]=v.choice);
 const reps=students().filter(p=>p.is_rep).sort((a,b)=>a.group_n-b.group_n);
 const groups=reps.map(r=>{const m=students().filter(p=>!p.is_rep&&p.path&&p.group_n===r.group_n);const c={A:0,B:0,N:0};m.forEach(x=>{if(by[x.id])c[by[x.id]]++});return{n:r.group_n,rep:r,size:m.length,c,rv:rv[r.id]}});
 return{groups,voted:Object.keys(by).length,eligible:students().filter(p=>!p.is_rep&&p.path).length,repVoted:Object.keys(rv).length}}
const bar=(c,t)=>{const p=k=>t?Math.round(100*c[k]/t):0;return `<div class="stack"><i style="width:${p('A')}%;background:var(--navy)"></i><i style="width:${p('B')}%;background:var(--sun)"></i><i style="width:${p('N')}%;background:#9aa6b8"></i></div><span class="xs">A ${c.A} · B ${c.B} · Not sure ${c.N}</span>`};
const arm=k=>`data-a="arm" data-v="${k}"`;
const confirmBtn=(key,label,cls='tbtn sun',act,val='')=>armed===key?`<button class="tbtn armed" data-a="${act}" data-v="${val}">Tap again to confirm</button>`:`<button class="${cls}" data-a="arm" data-v="${key}">${label}</button>`;

/* ---------- views ---------- */
function vGate(){return `<div style="max-width:420px;margin:80px auto"><div class="card"><h1>Team console</h1><p class="sm mute">Session <b>${esc(SESSION)}</b>. Enter the team passcode.</p>
 <form data-f="gate"><label class="f">Passcode<input id="pw" class="t" type="password" autocomplete="off"></label><button class="btn" style="margin-top:12px" type="submit">Open console</button></form>${loadErr?`<p class="err">${esc(loadErr)}</p>`:''}</div></div>`}
function vInit(){return `<div style="max-width:520px;margin:80px auto"><div class="card"><h1>Create session ${esc(SESSION)}</h1><p class="sm mute">This session doesn’t exist yet. Creating it sets up both decisions with the planted-error summaries.</p>
 <button class="btn" data-a="create">Create session</button><p class="xs mute">To use a different code, change <b>?s=CODE</b> in this page’s address.</p></div></div>`}
function vSession(){const s=D.session,n=students().length;const pl=plan(n,override);const live=s.status==='live';
 const byCol=COLLEGES.map(c=>[c,students().filter(p=>p.college===c)]).filter(x=>x[1].length);
 let qr='';try{const q=qrcode(0,'M');q.addData(testerUrl());q.make();qr=q.createSvgTag(6,0)}catch(e){}
 const lobby=`<div class="card"><h2>${live?'Session is live':'Lobby'}</h2><div class="row" style="gap:18px;align-items:flex-start;flex-wrap:wrap"><div class="qr">${qr}</div><div class="col" style="flex:1;min-width:200px"><span class="eyebrow">Testers open</span><div class="url">${esc(testerUrl())}</div><span class="eyebrow" style="margin-top:8px">Session code</span><span class="big2">${esc(SESSION)}</span></div></div></div>
 <div class="card"><div class="row"><div class="col" style="align-items:center;flex:1"><span class="big2">${n}</span><span class="sm mute">joined</span></div><div class="col" style="align-items:center;flex:1"><span class="big2">${(D.participants||[]).filter(p=>p.kind==='team').length}</span><span class="sm mute">team</span></div><div class="col" style="align-items:center;flex:1"><span class="big2">${(D.participants||[]).filter(p=>p.is_bot).length}</span><span class="sm mute">bots</span></div></div>
  ${live?`<p class="sm"><b>${s.rep_count}</b> reps · about <b>${s.group_size}</b> students each. Late joiners are dropped into a random group.</p>`
  :`<div class="row wrapr"><label class="f" style="flex:1">Number of reps<select id="ov" class="t">${['auto',1,2,3,4,5].map(v=>`<option value="${v}"${String(override)===String(v)?' selected':''}>${v==='auto'?'Auto':v}</option>`).join('')}</select></label></div>
  <p class="sm">${pl?`Preview: <b>${pl.r}</b> rep${pl.r>1?'s':''}, <b>${Number.isInteger(pl.g)?pl.g:pl.g.toFixed(1)}</b> students per group${Number.isInteger(pl.g)?'':' (uneven by 1; fine)'}.`:'Need at least 2 people to start.'}</p>
  ${confirmBtn('start','Start the session','tbtn sun','start')}`}</div>
 <div class="card"><h3>Joined by college</h3>${byCol.map(([c,l])=>`<div class="lr"><b class="sm" style="width:90px">${c}</b><span class="sm" style="flex:1">${l.map(p=>esc(p.name)).join(', ')}</span><b>${l.length}</b></div>`).join('')||'<p class="sm mute">Nobody yet.</p>'}</div>`;
 const decs=DECISIONS.map((d,i)=>{const st=stageOf(d.id);const ix=STAGES.indexOf(st);const t=tally(d.id);const posts=(D.posts||[]).filter(p=>p.decision_id===d.id);
  return `<div class="card"><div class="row"><span class="num">${i+1}</span><h2 style="flex:1">${d.q}</h2></div><div class="row">${dots(st)}<span class="sp"></span><span class="xs mute">Testers see: ${STATUS[st]}</span></div>
   <div class="row wrapr" style="gap:14px"><span class="sm"><b>${posts.length}</b> posts</span><span class="sm"><b>${(D.stars||[]).filter(x=>x.decision_id===d.id).length}</b> stars</span><span class="sm"><b>${(D.reports||[]).filter(r=>r.decision_id===d.id).length}</b> reports</span><span class="sm"><b>${t.voted}</b>/${t.eligible} voted</span><span class="sm"><b>${t.repVoted}</b>/${t.groups.length} reps voted</span></div>
   ${ix<4?(live||st!=='draft'?confirmBtn('adv'+d.id,`${NEXT[st]} →`,'tbtn sun','adv',d.id):`<button class="tbtn" disabled>Start the session first</button>`):'<p class="sm b">Finished.</p>'}
   ${ix>0?confirmBtn('back'+d.id,'← Step back one stage','tbtn ghost','back',d.id):''}</div>`}).join('');
 const tools=`<div class="card"><h3>Helpers</h3><div class="row wrapr"><button class="tbtn ghost" data-a="seed"${(D.participants||[]).some(p=>p.kind==='seed')?' disabled':''}>${(D.participants||[]).some(p=>p.kind==='seed')?'Starter posts added':'Add starter posts'}</button><button class="tbtn ghost" data-a="bots">Add 15 test bots</button><button class="tbtn ghost" data-a="botact">Make bots act</button></div>
  <p class="xs mute">Bots are for dry runs. “Make bots act” does what fits the stage: posts while open, reports while closed, votes while voting. Bots are flagged in the export. Add them after Start so they join groups.</p></div>
  <div class="card"><h3>Start over</h3><p class="sm mute">Deletes everything in session ${esc(SESSION)}. Export first.</p><div class="row"><input id="rs" class="t" placeholder="Type RESET" value="${esc(E.reset)}"><button class="tbtn ghost" data-a="reset">Reset session</button></div></div>`;
 return `<div class="grid"><div class="col" style="gap:16px">${lobby}</div><div class="col" style="gap:16px">${decs}${tools}</div></div>`}
function vSummaries(){return `<div class="grid">${DECISIONS.map(d=>{const sm=(D.summaries||[]).find(x=>x.decision_id===d.id)||{lines:[],published:false,checked:false};const lines=E.sum[d.id]||sm.lines;const planted=lines[d.errorIdx]!==d.errorFix&&lines[d.errorIdx]===d.summary[d.errorIdx];
  return `<div class="card"><h2>${d.q}</h2><div class="row wrapr">${chip(sm.published?'Published to testers':'Not published','sun')}${chip(sm.checked?'Checked':'Not checked')}${chip('Decision is: '+STAGE_NAME[stageOf(d.id)])}</div>
   ${lines.map((t,i)=>`<label class="f">Bullet ${i+1}${i===d.errorIdx&&planted?' (planted error)':''}<textarea class="s" data-sum="${d.id}" data-i="${i}">${esc(t)}</textarea></label>`).join('')}
   <div class="row wrapr"><button class="tbtn ghost" data-a="sumsave" data-v="${d.id}">Save</button><button class="tbtn ghost" data-a="sumfix" data-v="${d.id}">Fix the planted error</button><button class="tbtn ghost" data-a="sumchk" data-v="${d.id}">${sm.checked?'Un-check':'Mark checked'}</button><button class="tbtn sun" data-a="sumpub" data-v="${d.id}">${sm.published?'Unpublish':'Publish to testers'}</button></div>
   <p class="xs mute">Testers see the summary once it is published <b>and</b> the decision is Closed. Edits show up on their phones within a few seconds.</p></div>`}).join('')}</div>`}
function vReports(){const rs=[...(D.reports||[])].reverse();const caught=rs.filter(r=>r.caught).length;
 return `<div class="card"><div class="row"><div class="col" style="align-items:center;flex:1"><span class="big2">${rs.length}</span><span class="sm mute">reports</span></div><div class="col" style="align-items:center;flex:1"><span class="big2">${caught}</span><span class="sm mute">caught the planted error</span></div></div></div><div class="grid" style="margin-top:16px">${rs.map(r=>{const p=pById(r.participant_id);return `<div class="card"><div class="row">${chip(r.caught?'Caught the planted error':'Other issue',r.caught?'sun':'')}<span class="sp"></span><span class="xs mute">${new Date(r.created_at).toLocaleTimeString()}</span></div><p>“${esc(r.body)}”</p><span class="xs mute">${esc(p?.name||'?')} · ${esc(DECISIONS.find(d=>d.id===r.decision_id)?.q||'')}</span><button class="tbtn ghost" data-a="sumfix" data-v="${r.decision_id}">Fix the summary</button></div>`}).join('')||'<div class="card dash"><p class="sm mute">No reports yet. They appear here live.</p></div>'}</div>`}
function vResults(){return `<div class="grid">${DECISIONS.map(d=>{const t=tally(d.id);const st=stageOf(d.id);const note=E.note[d.id]!==undefined?E.note[d.id]:(D.stages.find(s=>s.decision_id===d.id)?.outcome_note||'');
 const tot={A:0,B:0,N:0};t.groups.forEach(g=>{tot.A+=g.c.A;tot.B+=g.c.B;tot.N+=g.c.N});const rt={A:0,B:0};t.groups.forEach(g=>{if(g.rv)rt[g.rv]++});
 return `<div class="card"><h2>${d.q}</h2><div class="row">${dots(st)}</div><h3>Whole room</h3>${bar(tot,tot.A+tot.B+tot.N)}
  ${t.groups.map(g=>{const n=g.c.A+g.c.B+g.c.N;const lean=g.c.A>g.c.B?'A':g.c.B>g.c.A?'B':'tie';return `<div class="lr" style="align-items:flex-start"><div class="col" style="flex:1;gap:3px"><b class="sm">Group ${g.n} · rep ${esc(g.rep.name)} · ${g.size} students</b>${bar(g.c,n)}</div><div class="col" style="align-items:flex-end;gap:0"><b class="sm">${g.rv?'Rep voted '+g.rv:'Rep not voted'}</b><span class="xs ${g.rv&&lean!=='tie'&&g.rv!==lean?'warnc':'mute'}">${g.rv?(lean==='tie'?'Students split':lean===g.rv?'Followed':'Went against'):''}</span></div></div>`}).join('')||'<p class="sm mute">Start the session to see groups.</p>'}
  <p class="sm"><b>Reps so far:</b> A ${rt.A} · B ${rt.B}${rt.A===rt.B&&t.repVoted?' (tied)':''} <span class="xs mute">(team only until the Result stage)</span></p>
  <label class="f">What changed because of the discussion (shown on the result)<input class="t" data-note="${d.id}" value="${esc(note)}"></label><button class="tbtn ghost" data-a="notesave" data-v="${d.id}">Save note</button></div>`}).join('')}</div>`}
function vRoster(){const ps=[...(D.participants||[])];return `<div class="card"><h2>Roster (${ps.length})</h2><table><tr><th>Name</th><th>College · year</th><th>Path</th><th>Persona</th><th>Group</th><th>Role</th><th>Status</th></tr>
 ${ps.map(p=>`<tr><td><b>${esc(p.name)}</b>${p.is_bot?' <span class="mk">bot</span>':''}${p.kind==='seed'?' <span class="mk">starter</span>':''}</td><td>${esc(p.college)} · ${esc(p.year)}</td><td>${p.kind==='team'?'Team':p.path?PATHS[p.path].letter+' · '+PATHS[p.path].short:'—'}</td><td>${esc(p.kind==='team'?p.team_label:personaTitle(p))}</td><td>${p.group_n??'—'}</td><td>${p.is_rep?'Rep':p.kind}</td><td class="${p.kind==='seed'||p.is_bot?'off':online(p.id)?'on':'off'}">${p.kind==='seed'?'—':p.is_bot?'bot':online(p.id)?'online':'offline'}</td></tr>`).join('')}</table></div>`}
function vExport(){return `<div class="card"><h2>Export data (CSV)</h2><p class="sm mute">Everything from session ${esc(SESSION)}, with names filled in. Bots and starter posts are flagged.</p><div class="row wrapr">${['participants','posts','votes','stars','rep_votes','reports'].map(k=>`<button class="tbtn ghost" data-a="csv" data-v="${k}">${k}.csv</button>`).join('')}<button class="tbtn sun" data-a="csv" data-v="all">Download all</button></div></div>`}
function view(){if(!authed)return vGate();if(!D)return `<p class="mute" style="padding:60px 0">Loading…</p>`;if(!D.session)return vInit();
 return {session:vSession,summaries:vSummaries,reports:vReports,results:vResults,roster:vRoster,export:vExport}[tab]()}
function render(force){
 const ae=document.activeElement;if(!force&&ae&&root.contains(ae)&&['TEXTAREA','INPUT','SELECT'].includes(ae.tagName))return;
 const id=ae&&root.contains(ae)?(ae.id||ae.dataset.sum+':'+ae.dataset.i||ae.dataset.note):null;const y=scrollY;
 const hd=authed&&D?.session?`<div class="thdr"><h1>Civic Lens · Team</h1>${chip('Session '+SESSION)}${chip(D.session.status==='live'?'Live':D.session.status)}<span class="sp" style="flex:1"></span><div class="ttabs">${[['session','Session'],['summaries','Summaries'],['reports','Reports'+((D.reports||[]).length?` (${D.reports.length})`:'')],['results','Results'],['roster','Roster'],['export','Export']].map(([k,l])=>`<button data-a="tab" data-v="${k}" aria-pressed="${tab===k}">${l}</button>`).join('')}</div></div>`:'';
 root.innerHTML=hd+view()+(msg?`<div class="msg" role="status">${esc(msg)}</div>`:'');scrollTo(0,y)}
/* ---------- data + actions ---------- */
async function load(){try{D=await call('team_dump');loadErr='';if(D&&D.session)for(const d of DECISIONS){}}catch(e){loadErr=e.message;if(/passcode/i.test(e.message)){authed=false;PASS='';sessionStorage.removeItem('clpass')}}render()}
const run=async(fn,okMsg)=>{if(busy)return;busy=true;try{await fn();if(okMsg)flash(okMsg)}catch(e){flash(e.message)}finally{busy=false;armed='';await load()}};
function csv(rows,cols){const q=v=>{v=v===null||v===undefined?'':String(v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};return [cols.join(','),...rows.map(r=>cols.map(c=>q(r[c])).join(','))].join('\n')}
function csvFor(k){const nm=id=>pname(id),dq=id=>DECISIONS.find(d=>d.id===id)?.q||id;
 if(k==='participants')return csv(D.participants.map(p=>({...p,persona_title:personaTitle(p)})),['id','name','college','year','major','kind','team_label','path','persona','persona_title','group_n','is_rep','is_bot','joined_at']);
 if(k==='posts')return csv(D.posts.map(p=>({...p,author:nm(p.author_id),author_path:pById(p.author_id)?.path||'',author_group:pById(p.author_id)?.group_n??'',decision:dq(p.decision_id),is_reply:p.parent_id?'yes':'no'})),['created_at','decision','author','author_path','author_group','kind','is_reply','report_back','body','source_url','id','parent_id']);
 if(k==='votes')return csv(D.votes.map(v=>({...v,name:nm(v.participant_id),group_n:pById(v.participant_id)?.group_n??'',decision:dq(v.decision_id)})),['decision','name','group_n','choice','updated_at']);
 if(k==='stars')return csv(D.stars.map(v=>({...v,name:nm(v.participant_id),decision:dq(v.decision_id),post:(D.posts.find(p=>p.id===v.post_id)||{}).body})),['decision','name','post']);
 if(k==='rep_votes')return csv(D.rep_votes.map(v=>({...v,rep:nm(v.rep_id),group_n:pById(v.rep_id)?.group_n??'',decision:dq(v.decision_id)})),['decision','rep','group_n','choice','updated_at']);
 if(k==='reports')return csv(D.reports.map(v=>({...v,name:nm(v.participant_id),decision:dq(v.decision_id)})),['created_at','decision','name','caught','body']);}
function download(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+text],{type:'text/csv'}));a.download=`civic-lens-${SESSION}-${name}.csv`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
const sumNow=d=>{const sm=(D.summaries||[]).find(x=>x.decision_id===d)||{lines:[],published:false,checked:false};return{sm,lines:(E.sum[d]||sm.lines).slice()}};
const saveSum=(d,over)=>{const {sm,lines}=sumNow(d);return call('team_save_summary',{p_decision:d,p_lines:over.lines||lines,p_published:over.published??sm.published,p_checked:over.checked??sm.checked}).then(()=>{delete E.sum[d]})};
const A={
 tab:v=>{tab=v;render(true)},
 arm:v=>{armed=v;clearTimeout(armT);armT=setTimeout(()=>{armed='';render(true)},4000);render(true)},
 create:()=>run(()=>call('team_init',{p_summaries:{d1:DECISIONS[0].summary,d2:DECISIONS[1].summary}}),'Session created'),
 start:()=>run(async()=>{const r=await call('team_start',{p_reps:override==='auto'?null:+override});flash(`Started: ${r.reps} reps, ${r.students} students`)}),
 adv:v=>run(()=>call('team_set_stage',{p_decision:v,p_stage:STAGES[Math.min(4,STAGES.indexOf(stageOf(v))+1)]}),'Advanced'),
 back:v=>run(()=>call('team_set_stage',{p_decision:v,p_stage:STAGES[Math.max(0,STAGES.indexOf(stageOf(v))-1)]}),'Stepped back'),
 seed:()=>run(()=>call('team_seed',{p_items:SEED_ITEMS}),'Starter posts added'),
 bots:()=>run(()=>call('team_add_bots',{p_n:15}),'Added 15 bots'),
 botact:()=>run(async()=>{const r=await call('team_bot_act');flash(`Bots: ${r.posts} posts, ${r.votes} votes, ${r.reports} reports`)}),
 reset:()=>run(async()=>{await call('team_reset',{p_confirm:E.reset});E.reset='';E.sum={};E.note={}},'Session reset'),
 sumsave:v=>run(()=>saveSum(v,{}),'Saved'),
 sumfix:v=>run(()=>{const d=DECISIONS.find(x=>x.id===v);const {lines}=sumNow(v);lines[d.errorIdx]=d.errorFix;return saveSum(v,{lines,checked:true})},'Error fixed and marked checked'),
 sumchk:v=>run(()=>saveSum(v,{checked:!sumNow(v).sm.checked}),'Updated'),
 sumpub:v=>run(()=>saveSum(v,{published:!sumNow(v).sm.published}),'Updated'),
 notesave:v=>run(()=>call('team_set_note',{p_decision:v,p_note:E.note[v]??''}).then(()=>{delete E.note[v]}),'Note saved'),
 csv:v=>{if(v==='all')['participants','posts','votes','stars','rep_votes','reports'].forEach((k,i)=>setTimeout(()=>download(k,csvFor(k)),i*350));else download(v,csvFor(v))}};
document.addEventListener('click',e=>{const el=e.target.closest('[data-a]');if(!el||el.disabled)return;e.preventDefault();const f=A[el.dataset.a];if(f)f(el.dataset.v)});
document.addEventListener('input',e=>{const t=e.target;
 if(t.dataset.sum){const d=t.dataset.sum;if(!E.sum[d])E.sum[d]=((D.summaries||[]).find(x=>x.decision_id===d)?.lines||[]).slice();E.sum[d][+t.dataset.i]=t.value}
 if(t.dataset.note)E.note[t.dataset.note]=t.value;if(t.id==='rs')E.reset=t.value});
document.addEventListener('change',e=>{if(e.target.id==='ov'){override=e.target.value;render(true)}});
document.addEventListener('submit',async e=>{e.preventDefault();if(e.target.dataset.f!=='gate')return;PASS=document.getElementById('pw').value;
 try{const ok=await DB.rpc('team_check',{p_pass:PASS});if(!ok){loadErr='That passcode is not right.';render();return}authed=true;loadErr='';sessionStorage.setItem('clpass',PASS);await load()}catch(er){loadErr=er.message;render()}});
(async function boot(){if(!DB.configured){root.innerHTML='<div class="card" style="margin:60px auto;max-width:520px"><h2>Not connected</h2><p>Fill in <b>js/config.js</b> with the Project URL and anon key.</p></div>';return}
 if(PASS){try{authed=await DB.rpc('team_check',{p_pass:PASS})}catch(e){}if(!authed)PASS=''}
 render();if(authed)await load();
 setInterval(()=>{if(authed&&!document.hidden)load()},3000);
 try{DB.sb.channel('team-'+SESSION).on('postgres_changes',{event:'*',schema:'public',table:'posts'},()=>authed&&load()).on('postgres_changes',{event:'*',schema:'public',table:'participants'},()=>authed&&load()).on('postgres_changes',{event:'*',schema:'public',table:'vote_ticks'},()=>authed&&load()).subscribe()}catch(e){}})();
