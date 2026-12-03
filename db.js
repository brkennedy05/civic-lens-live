/* All Supabase reads, writes and subscriptions live here. */
const DB=(()=>{
 const C=window.CL_CONFIG||{};
 const qs=new URLSearchParams(location.search);
 const session=(qs.get('s')||C.DEFAULT_SESSION||'TEST1').toUpperCase();
 const ns='cl:'+session+':'+(qs.get('as')||'');           // ?as=2 lets you test several "phones" in one browser
 const ls={get:k=>{try{return JSON.parse(localStorage.getItem(ns+':'+k))}catch(e){return null}},
           set:(k,v)=>{try{localStorage.setItem(ns+':'+k,JSON.stringify(v))}catch(e){}},
           del:k=>{try{localStorage.removeItem(ns+':'+k)}catch(e){}}};
 const uuid=()=>{if(crypto.randomUUID)return crypto.randomUUID();const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;
  const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`};
 const configured=!!(C.SUPABASE_URL&&!/PASTE/.test(C.SUPABASE_URL)&&C.SUPABASE_ANON_KEY&&!/PASTE/.test(C.SUPABASE_ANON_KEY)&&window.supabase);
 const sb=configured?window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}):null;
 const rpc=async(fn,args)=>{const {data,error}=await sb.rpc(fn,args||{});if(error)throw new Error(error.message||'Request failed');return data};
 const sel=async(table,col)=>{let q=sb.from(table).select('*').eq(col,session);if(table==='posts')q=q.order('created_at');const {data,error}=await q;if(error)throw new Error(error.message);return data};
 const tok=()=>ls.get('tok'),pid=()=>ls.get('pid');
 const T=()=>({p_token:tok()});
 return{session,ls,configured,sb,rpc,sel,pid,tok,uuid,
  fetch:{sessions:()=>sel('sessions','code'),participants:()=>sel('participants','session'),decision_stages:()=>sel('decision_stages','session'),
         posts:()=>sel('posts','session'),summaries:()=>sel('summaries','session'),vote_ticks:()=>sel('vote_ticks','session')},
  async join(f){const id=pid()||uuid(),t=tok()||uuid();
   const r=await rpc('join_session',{p_id:id,p_token:t,p_session:session,p_name:f.name,p_college:f.college,p_year:f.year,p_major:f.major||'',
     p_team_label:f.label||null,p_team_pass:f.pass||null});ls.set('pid',id);ls.set('tok',t);return r},
  getMe:()=>tok()?rpc('get_me',T()):Promise.resolve(null),
  heartbeat:()=>tok()?rpc('heartbeat',T()):Promise.resolve(),
  mine:()=>rpc('my_actions',T()),
  agg:d=>rpc('get_vote_agg',{...T(),p_decision:d}),
  results:d=>rpc('get_results',{...T(),p_decision:d}),
  post:o=>rpc('post_create',{...T(),p_decision:o.decision,p_kind:o.kind,p_body:o.body,p_src:o.src||null,p_parent:o.parent||null,p_report_back:!!o.reportBack}),
  vote:(d,c)=>rpc('cast_vote',{...T(),p_decision:d,p_choice:c}),
  star:(d,p)=>rpc('cast_star',{...T(),p_decision:d,p_post:p||null}),
  repVote:(d,c)=>rpc('cast_rep_vote',{...T(),p_decision:d,p_choice:c}),
  report:(d,b)=>rpc('send_report',{...T(),p_decision:d,p_body:b}),
  forget(){['pid','tok','revealed','screen','tab','dec','act','seen','explainer'].forEach(ls.del)},
  subscribe(onEvent,onStatus){
   const ch=sb.channel('cl-'+session+'-'+uuid().slice(0,6));
   [['sessions','code'],['participants','session'],['decision_stages','session'],['posts','session'],['summaries','session'],['vote_ticks','session']]
    .forEach(([t,c])=>ch.on('postgres_changes',{event:'*',schema:'public',table:t,filter:`${c}=eq.${session}`},()=>onEvent(t)));
   ch.subscribe(st=>onStatus&&onStatus(st));return ch}};
})();
