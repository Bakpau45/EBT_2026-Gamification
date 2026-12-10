const C=window.EBT_CONFIG||{};
if(!C.SUPABASE_URL||/ISI-DENGAN/.test(C.SUPABASE_URL+C.SUPABASE_ANON_KEY)){document.getElementById('app').innerHTML='<p>config.js belum diisi.</p>';throw new Error('config')}
const sb=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_ANON_KEY);
let lang='en',theme='light',mode='home',me=null,pv='quest',tab='game',dv=null,cf='',seen=0,rt=null,tmr=0,tgl=true,
    D={players:[],notif:[],priv:{},games:[],gameAns:{},gameQ:[],subs:{},parties:{},partyMembers:{},groups:[],groupMembers:[],history:[],myVocab:[],settings:null,serverNow:0,loadError:null},
    clockOffset=0,tickHandle=null,gp='',gpEdit=null,vq='',vf='',ve=null,
    newGame={title:'',quest:'main',kind:'mcq',points:10,timer:30,useTimer:false,party:false,partyMax:3,order:'seq'};
try{const x=JSON.parse(localStorage.getItem('ebt_set'));if(x){lang=x.lang||'en';theme=x.theme||'light'}}catch(e){}
Object.assign(EN,{
  'Nama player maksimal 24 karakter.':'Player name must be 24 characters or fewer.',
  'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.':'Too many attempts. Wait a moment and try again.',
  'Email atau password Host salah.':'Wrong Host email or password.','Akun ini bukan Host.':'This account is not a Host.',
  'Memuat...':'Loading...','Buat game baru':'New game','Pertanyaan':'Question',
  'Simpan':'Save','Batal':'Cancel','Mulai':'Start','Selesai':'End','Hapus':'Delete',
  'Beri poin':'Award points','Akhiri & bagi skor':'End & award','Tambah pertanyaan':'Add question','Edit':'Edit',
  'Belum ada game.':'No games yet.','Ikut':'Join','Lewati':'Skip','Kamu melewati quest ini.':'You skipped this quest.',
  'Waktu habis':'Time up','Kirim jawaban':'Submit answer','Kesempatan habis':'No attempts left',
  'Buat party':'Create party','Setuju':'Agree','Bubarkan':'Disband',
  'Mulai quiz':'Start quiz','Quiz selesai':'Quiz done','Benar! +':'Correct! +','Salah.':'Wrong.','poin':'pts'
});
async function emailFor(n){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(n.trim().toLowerCase()));return 'p'+Array.from(new Uint8Array(d)).map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,32)+'@'+(C.EMAIL_DOMAIN||'ebt-quest.app')}

async function loadData(){
  try{
    const q=[sb.from('players').select('id,name,avatar,score,team').order('score',{ascending:false}).order('name')];
    if(me){
      q.push(sb.from('notifications').select('id,message,created_at').order('id',{ascending:false}).limit(50));
      if(me.role==='host'){
        q.push(sb.from('player_private').select('id,real_name'));
        q.push(sb.from('games').select('*').order('id',{ascending:false}));
        q.push(sb.from('game_answers').select('*'));
        q.push(sb.from('game_questions').select('*').order('position'));
        q.push(sb.from('submissions').select('*'));
        q.push(sb.from('parties').select('*'));
        q.push(sb.from('party_members').select('*'));
        q.push(sb.from('groups').select('*').order('id'));
        q.push(sb.from('group_members').select('*'));
        q.push(sb.from('settings').select('*').eq('id',1).maybeSingle());
      } else {
        q.push(sb.rpc('get_player_games'));
        q.push(sb.rpc('get_player_history'));
        q.push(sb.from('vocabularies').select('*').order('created_at',{ascending:false}));
        q.push(sb.from('settings').select('*').eq('id',1).maybeSingle());
      }
    }
    const r=await Promise.all(q);
    D.players=r[0].data||[];
    D.loadError=null;
    if(me){
      const oldNotifId = D.notif.length > 0 ? D.notif[0].id : 0;
      D.notif=r[1].data||[];
      
      if (D.notif.length > 0 && D.notif[0].id > oldNotifId && oldNotifId > 0) {
        showSystemNotification(D.notif[0].message);
      }

      if(me.role==='host'){
        D.priv={}; (r[2].data||[]).forEach(p=>D.priv[p.id]=p);
        D.games=r[3].data||[];
        D.gameAns={}; (r[4].data||[]).forEach(a=>D.gameAns[a.game_id]=a);
        D.gameQ=r[5].data||[];
        D.subs={}; (r[6].data||[]).forEach(s=>D.subs[s.game_id+'|'+s.player_id]=s);
        D.parties={}; (r[7].data||[]).forEach(p=>(D.parties[p.game_id]=D.parties[p.game_id]||[]).push(p));
        D.partyMembers={}; (r[8].data||[]).forEach(m=>{ (D.partyMembers[m.party_id]=D.partyMembers[m.party_id]||[]).push(m); });
        D.groups=r[9].data||[];
        D.groupMembers=r[10].data||[];
        D.settings=r[11].data||{winners:3,almost_winners:1,almost_losers:1,losers:5};
      } else {
        const g=r[2];
        if(g.error){ D.loadError='Gagal memuat game: '+g.error.message; D.games=[]; }
        else { D.games=g.data.games||[]; clockOffset=Date.parse(g.data.server_now)-Date.now(); }
        D.history = r[3].data || [];
        D.myVocab = r[4].data || [];
        D.settings = r[5].data || {winners:3,almost_winners:1,almost_losers:1,losers:5};
      }
    }
  }catch(e){ D.loadError='Gagal memuat data: '+(e.message||e); }
}

function showSystemNotification(msg) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  if (navigator.serviceWorker) {
    navigator.serviceWorker.ready.then(reg => {
      reg.showNotification('EBT Quest', { body: msg, icon: './manifest.json', vibrate: [200, 100, 200] });
    });
  } else {
    new Notification('EBT Quest', { body: msg });
  }
}

function live(){if(rt)sb.removeChannel(rt);
  rt=sb.channel('ebt')
    .on('postgres_changes',{event:'*',schema:'public',table:'players'},bump)
    .on('postgres_changes',{event:'*',schema:'public',table:'notifications'},bump)
    .on('postgres_changes',{event:'*',schema:'public',table:'games'},bump)
    .on('postgres_changes',{event:'*',schema:'public',table:'submissions'},bump)
    .on('postgres_changes',{event:'*',schema:'public',table:'parties'},bump)
    .on('postgres_changes',{event:'*',schema:'public',table:'party_members'},bump)
    .on('postgres_changes',{event:'*',schema:'public',table:'groups'},bump)
    .on('postgres_changes',{event:'*',schema:'public',table:'group_members'},bump)
    .on('postgres_changes',{event:'*',schema:'public',table:'vocabularies'},bump)
    .on('postgres_changes',{event:'*',schema:'public',table:'settings'},bump)
    .subscribe()}
function bump(){clearTimeout(tmr);tmr=setTimeout(async()=>{await loadData();if(!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))render()},300)}
async function enter(){const{data:{session}}=await sb.auth.getSession();
 if(!session){me=null;await loadData();live();return render()}
 const h=await sb.rpc('is_host');me={id:session.user.id,role:h.data===true?'host':'player'};mode='home';
 await loadData();
 if(me.role==='player'&&!D.players.some(x=>x.id===me.id)){await sb.auth.signOut();me=null}
 seen=D.notif[0]?D.notif[0].id:0; live(); if(!tickHandle)tickHandle=setInterval(tick,1000); render()}
const srvNow=()=>Date.now()+clockOffset;
function tick(){const el=document.querySelectorAll('[data-cd]');let re=0;
  el.forEach(c=>{const end=+c.dataset.cd;const rem=end-srvNow();
    if(rem<=0){c.textContent='0:00';if(!c.dataset.done){c.dataset.done='1';re=1}}else c.textContent=fmt(rem)});
  if(re)setTimeout(async()=>{await loadData();render()},100)}
const fmt=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};

const A={
 go(m){mode=m;if(m==='rg')dv=rnd();render()},er(m){const e=$('#err');if(e)e.textContent=tr(m)},
 set(k,v){if(k==='lang')lang=v;else theme=v;try{localStorage.setItem('ebt_set',JSON.stringify({lang,theme}))}catch(e){}applySet();render()},
 av(){const pg=dv.g;for(const[i,k]of M){const v=$('#'+i).value;dv[k]=v[0]==='#'?v:+v}if(!dv.g&&dv.hd===5)dv.hd=0;if(pg!==dv.g)A.hds();$('#avp').innerHTML=avatar(dv,null,120)},
 hds(){const s=$('#ah2');s.innerHTML=(dv.g?HDN:HDN.map((t,i)=>i===5?null:t)).map((t,i)=>t?`<option value="${i}"${i===dv.hd?' selected':''}>${t}</option>`:'').join('');i18n(s)},
 rnd(){dv=rnd();A.hds();for(const[i,k]of M)$('#'+i).value=dv[k];$('#avp').innerHTML=avatar(dv,null,120)},
 async reg(){const real=val('r').trim(),n=val('n').trim(),p=val('p').trim();
  if(!real||!n||real.length>80)return A.er('Isi nama lengkap dan nama player.');if(n.length>24)return A.er('Nama player maksimal 24 karakter.');
  if(!/^\d{11}$/.test(p))return A.er('Password harus tepat 11 angka.');
  const r=await sb.auth.signUp({email:await emailFor(n),password:p});
  if(r.error)return A.er(/registered|exists/i.test(r.error.message)?'Nama player sudah dipakai. Pilih nama lain.':r.error.status===429?'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.':r.error.message);
  if(!r.data.session)return A.er('Konfirmasi email masih aktif di Supabase (Authentication > Providers > Email).');
  const id=r.data.user.id,a=await sb.from('players').insert({id,name:n,avatar:dv});
  if(a.error){await sb.auth.signOut();return A.er(a.error.message)}
  const b=await sb.from('player_private').insert({id,real_name:real});if(b.error)return A.er(b.error.message);
  await enter()},
 async login(){const n=val('n').trim(),p=val('p').trim();if(!n||!p)return A.er('Nama player atau password salah.');
  const r=await sb.auth.signInWithPassword({email:await emailFor(n),password:p});
  if(r.error)return A.er(r.error.status===429?'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.':'Nama player atau password salah.');await enter()},
 async hl(){const r=await sb.auth.signInWithPassword({email:val('n').trim(),password:val('p')});if(r.error)return A.er('Email atau password Host salah.');
  const h=await sb.rpc('is_host');if(h.data!==true){await sb.auth.signOut();return A.er('Akun ini bukan Host.')}await enter()},
 async out(){await sb.auth.signOut();me=null;mode='home';D={players:[],notif:[],priv:{},games:[],gameAns:{},gameQ:[],subs:{},parties:{},partyMembers:{},groups:[],groupMembers:[],history:[],myVocab:[],settings:null,serverNow:0,loadError:null};await loadData();render()},
 pv(v){pv=v;if(v==='alert'&&D.notif[0])seen=D.notif[0].id;render()},ok(){seen=D.notif[0].id;render()},tab(t){tab=t;gp='';render()},
 tgExpr(){tgl=!tgl;render()},
 reqNotif(){if(!("Notification" in window))return alert('HP ini tidak mendukung notifikasi web.');
  Notification.requestPermission().then(p=>{if(p==='granted'){alert('Notifikasi berhasil diaktifkan!');showSystemNotification('Halo! Notifikasi EBT Quest sudah aktif.');}else{alert('Izin notifikasi ditolak.');}});
 },
 
 // --- HOST ACTIONS ---
 async sc(id,v){await sb.from('players').update({score:+v||0}).eq('id',id)},
 async del(id){if(cf!==id){cf=id;return render()}await sb.rpc('host_delete_player',{p_id:id});cf='';await loadData();render()},
 async send(){const m=val('nm').trim();if(!m)return;const r=await sb.from('notifications').insert({message:m});if(r.error)return A.er(r.error.message);await loadData();render()},
 async delNotif(id){await sb.from('notifications').delete().eq('id',id);await loadData();render()},
 async delAllNotif(){if(!confirm('Hapus semua riwayat notifikasi?'))return; const r=await sb.from('notifications').delete().gte('id',0); if(r.error)return alert(r.error.message); await loadData();render();},
 newSet(k,v){newGame[k]=v}, newToggle(){gp=gp==='new'?'':'new';if(gp==='new')newGame={title:'',quest:'main',kind:'mcq',points:10,timer:30,useTimer:false,party:false,partyMax:3,order:'seq'};render()},
 async createGame(){
  const g={...newGame};
  if(!g.title.trim())return alert('Judul wajib diisi');
  const r=await sb.rpc('host_create_game',{p_title:g.title.trim(),p_quest:g.quest,p_kind:g.kind,
    p_points:+g.points||0,p_timer:g.useTimer?(+g.timer||0):0,p_party:!!g.party,p_party_max:+g.partyMax||3,p_order:g.order});
  if(r.error)return alert(r.error.message);
  gpEdit=r.data; gp=''; newGame={title:'',quest:'main',kind:'mcq',points:10,timer:30,useTimer:false,party:false,partyMax:3,order:'seq'};
  await loadData(); render();
  alert('Game dibuat. Sekarang isi detail di form "Detail" yang muncul, lalu klik Simpan.')},
 editGame(id){gpEdit=id;render()}, closeEdit(){gpEdit=null;render()},
 async saveSingle(){
  const gid=gpEdit;if(!gid)return;const g=D.games.find(x=>x.id===gid);if(!g)return;
  const settings={};
  const pa=$('#hg_party'),pm=$('#hg_pmax'),ut=$('#hg_usetimer'),tm=$('#hg_timer');
  if(pa)settings.party_enabled=pa.checked; if(pm)settings.party_max=+pm.value||3;
  if(ut)settings.timer_seconds=ut.checked?((+tm.value)||30):0;
  if(Object.keys(settings).length){const u=await sb.from('games').update(settings).eq('id',gid);if(u.error)return alert('Gagal simpan pengaturan: '+u.error.message)}
  if(g.kind==='quiz'){await loadData();render();alert('Pengaturan tersimpan.');return}
  
  const prompt=val('hg_prompt'),optsRaw=val('hg_opts'),hintsRaw=val('hg_hints'),ans=val('hg_ans'),actor=val('hg_actor').trim();
  let opts=null,hints=null;
  if(optsRaw.trim())opts=optsRaw.split(',').map(s=>s.trim()).filter(Boolean);
  if(hintsRaw.trim())hints=hintsRaw.split('|').map(s=>s.trim()).filter(Boolean);
  
  const r=await sb.rpc('host_set_single_answer',{p_game_id:gid,p_prompt:prompt,p_options:opts,p_hints:hints,p_answer:ans});
  if(r.error)return alert('Gagal simpan: '+r.error.message);
  
  if(g.kind==='charades'){
    if(actor){const a=await sb.rpc('host_set_actor',{p_game_id:gid,p_actor:actor});if(a.error)return alert('Gagal set actor: '+a.error.message)}
    else {await sb.from('games').update({actor_id:null}).eq('id',gid)}
  }
  await loadData(); render(); alert('Tersimpan.')},
 async addQuestion(){
  const gid=gpEdit;if(!gid)return;
  const kind=val('hq_k'),q=val('hq_q').trim(),optsRaw=val('hq_o'),ans=val('hq_a').trim(),pts=+val('hq_p')||10;
  if(!q||!ans)return alert('Pertanyaan dan jawaban wajib');
  let opts=null;if(kind==='mcq'&&optsRaw.trim())opts=optsRaw.split(',').map(s=>s.trim()).filter(Boolean);
  const r=await sb.rpc('host_add_question',{p_game_id:gid,p_kind:kind,p_question:q,p_options:opts,p_answer:ans,p_points:pts});
  if(r.error)return alert(r.error.message);await loadData();render()},
 async delQuestion(qid){if(cf!==qid){cf=qid;return render()}await sb.rpc('host_delete_question',{p_question_id:qid});cf='';await loadData();render()},
 async startGame(id){const r=await sb.rpc('host_start_game',{p_game_id:id});if(r.error)return alert(r.error.message);await loadData();render()},
 async endGame(id){const r=await sb.rpc('host_end_game',{p_game_id:id});if(r.error)return alert(r.error.message);await loadData();render()},
 async delGame(id){if(cf!==('g'+id)){cf='g'+id;return render()}await sb.rpc('host_delete_game',{p_game_id:id});cf='';await loadData();render()},
 async revealHint(id){await sb.rpc('host_reveal_hint',{p_game_id:id});await loadData();render()},
 async award(id){const pid=val('aw'+id);if(!pid)return;const r=await sb.rpc('host_award_points',{p_game_id:id,p_player_id:pid});
  if(r.error)return alert(r.error.message);const d=r.data;if(d.error)return alert(d.error);await loadData();render()},
 async finalizeParty(gid,pid){const r=await sb.rpc('host_finalize_party',{p_game_id:gid,p_party_id:pid});
  if(r.error)return alert(r.error.message);const d=r.data;if(d.error)return alert(d.error);await loadData();render()},
 async hostDeleteParty(pid){if(cf!==('p'+pid)){cf='p'+pid;return render()}await sb.rpc('host_delete_party',{p_party_id:pid});cf='';await loadData();render()},
 async randomParties(gid){if(!confirm('Hapus semua party yang ada dan acak ulang?'))return;
  const r=await sb.rpc('host_random_parties',{p_game_id:gid});if(r.error)return alert(r.error.message);
  if(r.data.error)return alert(r.data.error);await loadData();render()},
 async createPartyManual(gid){const ids=[...document.querySelectorAll('.pmsel_'+gid+':checked')].map(e=>e.value);
  if(ids.length<2)return alert('Pilih minimal 2 anggota');
  const r=await sb.rpc('host_create_party',{p_game_id:gid,p_member_ids:ids});
  if(r.error)return alert(r.error.message);if(r.data.error)return alert(r.data.error);
  gp=''; await loadData();render()},
 toggleManualParty(gid){gp=gp===('party_'+gid)?'':('party_'+gid);render()},
 
 async randTeams(){const c=+val('nt')||2; const r=await sb.rpc('host_rand_teams',{p_count:c}); if(r.error)return alert(r.error.message); await loadData(); render();},
 async randTeamsBal(){const c=+val('nt')||2; const r=await sb.rpc('host_rand_teams_bal',{p_count:c}); if(r.error)return alert(r.error.message); await loadData(); render();},
 async clearTeams(){const r=await sb.rpc('host_clear_teams'); if(r.error)return alert(r.error.message); await loadData();render()},
 async assignTeam(id,v){const r=await sb.from('players').update({team:+v||null}).eq('id',id); if(r.error)return alert(r.error.message); await loadData();render()},
 async randGroups(){const c=+val('ngr')||2; const r=await sb.rpc('host_rand_groups',{p_count:c}); if(r.error)return alert(r.error.message); await loadData(); render();},
 async randGroupsBal(){const c=+val('ngr')||2; const r=await sb.rpc('host_rand_groups_bal',{p_count:c}); if(r.error)return alert(r.error.message); await loadData(); render();},
 async addToGroup(gid,pid){if(!pid)return; const r=await sb.from('group_members').insert({group_id:gid, player_id:pid}); if(r.error)return alert(r.error.message); await loadData(); render();},
 async removeFromGroup(gid,pid){const r=await sb.from('group_members').delete().eq('group_id',gid).eq('player_id',pid); if(r.error)return alert(r.error.message); await loadData(); render();},
 async saveSettings(){
  const w=+val('cw')||0, aw=+val('caw')||0, al=+val('cal')||0, l=+val('cl')||0; 
  const r=await sb.from('settings').update({winners:w, almost_winners:aw, almost_losers:al, losers:l}).eq('id',1); 
  if(r.error)return alert(r.error.message); 
  await loadData(); render();
 },

 // --- PLAYER ACTIONS ---
 async joinQuest(id,d){await sb.rpc('join_side_quest',{p_game_id:id,p_decision:d});await loadData();render()},
 async submitAns(id,v){const r=await sb.rpc('submit_answer',{p_game_id:id,p_answer:v});
  if(r.error)return alert(r.error.message);const d=r.data;if(d.error)return alert(d.error);
  if(d.correct)alert('Benar! +'+d.points+' poin');else if(d.exhausted)alert('Kesempatan habis.');else alert('Salah. Sisa '+(d.max_attempts-d.attempts)+' kesempatan.');
  await loadData();render()},
 async startQuiz(id){const r=await sb.rpc('start_quiz',{p_game_id:id});
  if(r.error)return alert(r.error.message);const d=r.data;if(d.error)return alert(d.error);
  const g=D.games.find(x=>x.id===id); if(g) g._q=d.q; await loadData(); render()},
 async submitQuiz(id,v){const r=await sb.rpc('submit_quiz_answer',{p_game_id:id,p_answer:v});
  if(r.error)return alert(r.error.message);const d=r.data;if(d.error)return alert(d.error);
  const g=D.games.find(x=>x.id===id); if(g){ if(d.next){g._q=d.next}else{g._q=null} } await loadData(); render()},
 async agreeParty(pid){await sb.rpc('player_agree_party',{p_party_id:pid});await loadData();render()},
 async disbandParty(pid){await sb.rpc('player_disband_party',{p_party_id:pid});await loadData();render()},
 async createParty(gid){const ids=[...document.querySelectorAll('.pm'+gid+':checked')].map(e=>e.value);
  const r=await sb.rpc('player_create_party',{p_game_id:gid,p_member_ids:ids});
  if(r.error)return alert(r.error.message);const d=r.data;if(d.error)return alert(d.error);await loadData();render()},
 vsearch(v){vq=v;render()}, vfil(v){vf=v;render()}, vedit(id){ve=id;render()},
 async vdel(id){if(cf!=='v'+id){cf='v'+id;return render()}await sb.from('vocabularies').delete().eq('id',id);cf='';await loadData();render()},
 async vsave(){const w=val('vw').trim(),m=val('vm').trim(),p=val('vp');
  if(!w||!m)return alert('Isi kata dan arti');
  if(ve){await sb.from('vocabularies').update({word:w,meaning:m,pos:p}).eq('id',ve);ve=null;}
  else{await sb.from('vocabularies').insert({player_id:me.id,word:w,meaning:m,pos:p});}
  await loadData();render()}
};

const badge=(txt,cls)=>`<span class="b ${cls||''}">${txt}</span>`;
const getStatusBadge=(i, n) => {
  const w = D.settings ? D.settings.winners : 3;
  const aw = D.settings ? D.settings.almost_winners : 1;
  const al = D.settings ? D.settings.almost_losers : 1;
  const l = D.settings ? D.settings.losers : 5;
  
  if(i < w) return `<span class="b">🏆 Menang</span>`;
  if(i >= n - l) return `<span class="b" style="background:#333;color:#fff">💀 Kalah</span>`;
  if(i < w + aw) return `<span class="b" style="background:var(--pool);color:var(--on)">🤤 Hampir Menang</span>`;
  if(i >= n - l - al && i < n - l) return `<span class="b" style="background:var(--coral);color:var(--on)">😰 Hampir Kalah</span>`;
  return '';
};
const rank=(L,m2)=>{
  return card('<h2>Peringkat</h2>'+L.map((x,i)=>`
    <div class="row ${x.id===m2?'me':''}">
      <span style="display:flex;align-items:center;gap:6px">${avatar(x.avatar,null,36)}${i+1}. ${esc(x.name)}</span>
      <span>${getStatusBadge(i, L.length)} <b>${x.score}</b></span>
    </div>`).join(''));
};
const nl=()=>card('<h2>Riwayat Notifikasi</h2>'+(D.notif.map(n=>`<div class="row" style="padding:4px 0;border-bottom:1px solid var(--ln)"><span>${esc(n.message)}</span><span class="mut">${new Date(n.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span></div>`).join('')||'<p class="mut">Belum ada notifikasi.</p>'));
const spec=()=>`<div class="row"><h1>Spectator</h1><button class="s" onclick="A.go('home')">Kembali</button></div>`+rank(D.players,null);

function histView(){
  let h='';
  if(D.history){
    h=D.history.map(g=>{
      let status='Try Again Another Time', color='#5a6b70';
      if(g.quest_type==='side'&&g.my_join==='skip'){status='Skipped';}
      else if(g.my_sub&&g.my_sub.correct){status='Done';color='#1f7a45';}
      else if(g.my_sub&&!g.my_sub.correct){status='Failed';color='#b8351f';}
      else if(g.my_quiz&&g.my_quiz.done){status='Done ('+g.my_quiz.points+' pts)';color='#1f7a45';}
      return `<div class="win" style="background:${color}"><b>${esc(g.title)}</b><span>${status}</span></div>`;
    }).join('');
  }
  return card('<h2>Riwayat Quest</h2>'+(h||'<p class="mut">Belum ada riwayat.</p>'));
}
function vocabView(){
  const myVocab = D.myVocab||[];
  const list = myVocab.filter(x=>(!vf||x.pos===vf) && (!vq||(x.word+' '+x.meaning).toLowerCase().includes(vq.toLowerCase())));
  const x = ve ? myVocab.find(i=>i.id===ve) : null;
  const posList=['Noun','Verb','Adjective','Adverb','Pronoun','Preposition','Conjunction','Interjection','Determiner','Phrase'];
  let form = `<h2>${x?'Edit Kata':'Tambah Kosakata'}</h2>
    <input id="vw" placeholder="Kata (English)" value="${esc(x?x.word:'')}">
    <input id="vm" placeholder="Arti (Indonesia)" value="${esc(x?x.meaning:'')}">
    <select id="vp">${posList.map(p=>`<option${p===(x?x.pos:'Noun')?' selected':''}>${p}</option>`).join('')}</select>
    <button onclick="A.vsave()">${x?'Simpan':'Tambah'}</button>
    ${x?'<button class="s" onclick="ve=null;render()">Batal</button>':''}`;
  let filter = `<input id="vs" placeholder="Cari kata..." value="${esc(vq)}" oninput="A.vsearch(this.value)">
    <select id="vf" onchange="A.vfil(this.value)"><option value="">Semua jenis</option>${posList.map(p=>`<option${p===vf?' selected':''}>${p}</option>`).join('')}</select>`;
  let items = list.map(item=>`<div class="row" style="padding:6px 0;border-bottom:1px solid var(--ln);align-items:flex-start">
    <span><b>${esc(item.word)}</b> <span class="b">${esc(item.pos)}</span><div class="mut">${esc(item.meaning)}</div></span>
    <span style="white-space:nowrap"><button class="s" onclick="A.vedit(${item.id})">Edit</button><button class="d" onclick="A.vdel(${item.id})">${cf==='v'+item.id?'Yakin?':'Hapus'}</button></span>
  </div>`).join('') || '<p class="mut">Belum ada kosakata.</p>';
  return card(form) + card(`<h2>Kosakata Saya (${myVocab.length})</h2>${filter}<div style="margin-top:10px">${items}</div>`);
}

function questCard(g){
  const ends=+new Date(g.ends_at||0);
  const cd=ends?`<div class="big" data-cd="${ends}" role="timer">${fmt(ends-srvNow())}</div>`:'';
  const hd=`<h2>${esc(g.title)} ${badge(g.quest_type==='side'?'Side Quest':'Main Quest')} ${g.kind!=='quiz'?badge(g.points+' poin'):''}</h2>`;
  if(g.quest_type==='side'&&!g.my_join)return card(hd+cd+`<p>Mau ikut quest ini?</p><button onclick="A.joinQuest(${g.id},'join')">Ikut</button><button class="s" onclick="A.joinQuest(${g.id},'skip')">Lewati</button>`);
  if(g.my_join==='skip')return card(hd+'<p class="mut">Kamu melewati quest ini.</p>');
  if(!['manual','quiz'].includes(g.kind)&&!g.has_answers)return card(hd+'<p class="err">Host belum mengisi pertanyaan dan jawaban.</p>');
  let body='';
  
  if(g.kind==='manual'){
    body = g.prompt ? `<div style="white-space:pre-wrap; line-height:1.5;">${esc(g.prompt)}</div><hr><p class="mut">Ikuti arahan panitia. Poin diberikan langsung oleh Host.</p>` : '<p>Ikuti arahan panitia. Poin diberikan langsung oleh Host.</p>';
  }
  else if(g.kind==='quiz')body=quizBody(g);
  else if(g.kind==='charades'&&g.actor_id===me.id)body=`<p class="mut">Giliranmu memeragakan:</p><div class="big">${esc(g.prompt||'')}</div>`;
  else{
    if(g.kind==='find')body+=`<p>Hint lokasi:</p><ol>${(g.hints||[]).map(h=>`<li>${esc(h)}</li>`).join('')||'<li class="mut">Belum ada hint.</li>'}</ol>`;
    else if(g.kind==='charades')body+='<p>Tebak kata dari peragaan:</p>';
    else if(g.prompt)body+=`<p>${esc(g.prompt)}</p>`;
    const sub=g.my_submission;
    const maxAtt = g.kind==='charades' ? 2 : 1; 
    if(sub&&sub.correct)body+=`<p class="me">Benar! +${sub.points} poin</p>`;
    else if(sub&&sub.attempts>=maxAtt)body+=`<p class="err">Kesempatan habis.</p>`;
    else if(sub)body+=`<p class="mut">Salah. Sisa ${maxAtt-sub.attempts} kesempatan.</p>`;
    if(!sub||(!sub.correct&&sub.attempts<maxAtt)){ 
      if(g.kind==='mcq'&&g.options)body+=g.options.map(o=>`<button class="s" onclick="A.submitAns(${g.id},'${esc(o).replace(/'/g,"\\'")}')">${esc(o)}</button>`).join('');
      else body+=`<input id="ans${g.id}" placeholder="Jawabanmu"><button onclick="A.submitAns(${g.id},val('ans${g.id}'))">Kirim jawaban</button>`;
    }
  }
  return card(hd+cd+body+(g.party_enabled?partyUI(g):''));
}
function partyUI(g){
  const parties=g.parties||[];
  const mine=parties.find(p=>(p.members||[]).some(m=>m.player_id===me.id));
  let h='<hr><h2>Party</h2>';
  if(mine){
    h+=(mine.members||[]).map(m=>{const pl=D.players.find(x=>x.id===m.player_id)||{};
      return `<div class="row"><span>${esc(pl.name||'?')}</span><span class="${m.agreed?'me':'mut'}">${m.agreed?'setuju':'menunggu'}</span></div>`}).join('');
    if(!(mine.members||[]).some(m=>m.player_id===me.id&&m.agreed))
      h+=`<button onclick="A.agreeParty(${mine.id})">Setuju</button>`;
    h+=`<button class="s" onclick="A.disbandParty(${mine.id})">Bubarkan</button>`;
    return h;
  }
  const taken=new Set();parties.forEach(p=>(p.members||[]).forEach(m=>taken.add(m.player_id)));taken.add(me.id);
  const avail=D.players.filter(p=>!taken.has(p.id));
  if(!avail.length)return h+'<p class="mut">Tidak ada pemain yang bisa diajak.</p>';
  h+=avail.map(p=>`<label><input type="checkbox" class="pm${g.id}" value="${p.id}"> ${esc(p.name)}</label><br>`).join('');
  h+=`<button onclick="A.createParty(${g.id})">Buat party (maks. ${g.party_max})</button>`;
  return h;
}
function quizBody(g){
  const q=g.my_quiz;
  if(!q)return `<p>${g.timer_seconds?'Timer '+g.timer_seconds+' detik':''}</p><button onclick="A.startQuiz(${g.id})">Mulai quiz</button>`;
  if(q.done)return `<p class="me">Quiz selesai. Skor: ${q.points}</p>`;
  const cur=g._q;
  if(!cur)return '<p class="mut">Memuat soal...</p>';
  return `<p class="mut">Soal ${q.index+1} dari ${q.total}</p><p>${esc(cur.question)}</p>`+
    (cur.kind==='mcq'?cur.options.map(o=>`<button class="s" onclick="A.submitQuiz(${g.id},'${esc(o).replace(/'/g,"\\'")}')">${esc(o)}</button>`).join(''):
     `<input id="qz${g.id}" placeholder="Jawaban"><button onclick="A.submitQuiz(${g.id},val('qz${g.id}'))">Kirim</button>`);
}

function playerView(){
  const i=D.players.findIndex(x=>x.id===me.id),u=D.players[i];if(!u)return card('<p class="mut">Memuat...</p>');
  const n0=D.notif[0],b=(v,l)=>`<button class="${pv===v?'':'s'}" onclick="A.pv('${v}')">${l}</button>`;
  let q='';
  if(D.loadError)q=`<div class="card"><p class="err">${esc(D.loadError)}</p></div>`;
  else q=(D.games||[]).map(questCard).join('');
  if(!q)q=card('<h2>Belum ada quest aktif</h2><p class="mut">Tunggu pengumuman dari Host.</p>');
  
  let content = '';
  if(pv==='alert') content = nl();
  else if(pv==='rank') content = rank(D.players,me.id);
  else if(pv==='hist') content = histView();
  else if(pv==='vocab') content = vocabView();
  else content = q;

  const n = D.players.length;
  const w = D.settings ? D.settings.winners : 3;
  const aw = D.settings ? D.settings.almost_winners : 1;
  const al = D.settings ? D.settings.almost_losers : 1;
  const l = D.settings ? D.settings.losers : 5;
  
  let statusLabel = null;
  if (i < w) statusLabel = 'Menang';
  else if (i >= n - l) statusLabel = 'Kalah';
  else if (i < w + aw) statusLabel = 'Hampir menang';
  else if (i >= n - l - al && i < n - l) statusLabel = 'Hampir kalah';
  
  const avatarExpr = tgl && statusLabel ? MD[statusLabel] : null;
  
  const showNotifBtn = "Notification" in window && Notification.permission !== "granted";

  return (n0&&n0.id>seen?`<div class="toast" role="status">${esc(n0.message)} <button class="s" onclick="A.ok()">Tutup</button></div>`:'')+
    card(`
      <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px;">
        <button class="s" style="margin:0; padding:4px 10px; font-size:0.8rem;" onclick="A.out()">Log out</button>
        <div style="text-align:right;">
          <div style="font-weight:bold; font-size:1.25rem; line-height:1;">#${i+1}</div>
          <div class="mut" style="font-size:0.85rem; margin-top:2px;">poin: ${u.score}</div>
        </div>
      </div>
      <div style="display:flex; align-items:flex-start; gap:14px;">
        <div style="display:flex; flex-direction:column; align-items:center; gap:4px; flex-shrink:0;">
          ${avatar(u.avatar, avatarExpr, 96)}
          <button class="s" style="margin:0; padding:2px 8px; font-size:0.7rem; white-space:nowrap; border-radius:12px;" onclick="A.tgExpr()">
            Ekspresi: ${tgl ? 'Status' : 'Awal'}
          </button>
        </div>
        <div style="display:flex; flex-direction:column; gap:6px; flex:1; padding-top: 6px;">
          <div style="font-weight:bold; font-size:1.35rem; line-height:1;">${esc(u.name)}</div>
          <div>${getStatusBadge(i, n)}</div>
          ${u.team ? `<div><span class="b">Tim ${u.team}</span></div>` : ''}
          ${showNotifBtn ? `<div><button class="s" style="padding:2px 6px; font-size:0.7rem; margin-top:4px" onclick="A.reqNotif()">Aktifkan Notif HP</button></div>` : ''}
        </div>
      </div>
    `)+
    `<div style="display:flex;flex-wrap:wrap;gap:4px;margin:10px 0">
      ${b('quest','Quest')}${b('alert','Alert')}${b('rank','Ranking')}${b('hist','History')}${b('vocab','My Vocab')}
    </div>`+
    content;
}

function hostNewGame(){
  if(gp!=='new')return '';
  const n=newGame;
  const opt=(arr,v)=>arr.map(([x,t])=>`<option value="${x}"${v===x?' selected':''}>${t}</option>`).join('');
  return card(`<h2>Buat game baru</h2>
    <label>Judul</label><input id="ng_title" value="${esc(n.title)}" oninput="A.newSet('title',this.value)">
    <label>Jenis quest</label><select id="ng_q" onchange="A.newSet('quest',this.value)">${opt([['main','Main Quest'],['side','Side Quest']],n.quest)}</select>
    <label>Jenis game</label><select id="ng_k" onchange="A.newSet('kind',this.value)">${opt([['mcq','Quiz pilihan ganda'],['short','Quiz isian singkat'],['manual','Game manual'],['charades','Tebak gaya, kata, ekspresi'],['find','Find Me (hint lokasi)'],['quiz','Quiz multi-soal']],n.kind)}</select>
    <label>Poin untuk game ini</label><input id="ng_pt" type="number" value="${n.points}" oninput="A.newSet('points',this.value)">
    <label><input id="ng_ut" type="checkbox"${n.useTimer?' checked':''} onchange="A.newSet('useTimer',this.checked);render()"> Pakai timer</label>
    <label>Durasi timer (detik)</label><input id="ng_tm" type="number" value="${n.timer}" oninput="A.newSet('timer',this.value)"${n.useTimer?'':' disabled'}>
    <label><input id="ng_pa" type="checkbox"${n.party?' checked':''} onchange="A.newSet('party',this.checked);render()"> Pakai party</label>
    <label>Maksimal anggota per party</label><input id="ng_pm" type="number" value="${n.partyMax}" oninput="A.newSet('partyMax',this.value)">
    <label>Urutan soal (khusus quiz)</label><select id="ng_ord" onchange="A.newSet('order',this.value)">${opt([['seq','Berurutan'],['rnd','Acak per peserta']],n.order)}</select>
    <button onclick="A.createGame()">Simpan dan lanjut isi detail</button>
    <button class="s" onclick="A.newToggle()">Batal</button>`);
}
function hostGameForm(){
  if(!gpEdit)return '';
  const g=D.games.find(x=>x.id===gpEdit);if(!g)return '';
  const isDraft=g.status==='draft';
  const ans=D.gameAns[g.id]||{};
  
  const settings=isDraft?`
    <hr><h3>Pengaturan game</h3>
    <label><input id="hg_party" type="checkbox"${g.party_enabled?' checked':''}> Pakai party</label>
    <label>Maks. anggota party</label><input id="hg_pmax" type="number" value="${g.party_max}">
    <label><input id="hg_usetimer" type="checkbox"${g.timer_seconds>0?' checked':''}> Pakai timer</label>
    <label>Durasi timer (detik)</label><input id="hg_timer" type="number" value="${g.timer_seconds||30}">
  `:'';
  
  if(g.kind==='quiz'){
    return card(`<h2>Quiz: ${esc(g.title)}</h2>
      ${D.gameQ.filter(q=>q.game_id===g.id).length?'':'<p class="err">⚠ Tambah minimal satu pertanyaan di bawah, lalu klik ▶ Mulai.</p>'}
      <h3>Daftar pertanyaan (${D.gameQ.filter(q=>q.game_id===g.id).length})</h3>
      ${D.gameQ.filter(q=>q.game_id===g.id).map((q,i)=>`<div class="row" style="padding:4px 0;border-bottom:1px solid var(--ln)">
        <span>${i+1}. ${esc(q.question)} <span class="mut">(${q.kind}, ${q.points}p)</span></span>
        <button class="d" onclick="A.delQuestion(${q.id})">${cf===q.id?'Yakin?':'Hapus'}</button></div>`).join('')||'<p class="mut">Belum ada pertanyaan.</p>'}
      ${settings}
      <hr><h3>Tambah pertanyaan</h3>
      <label>Jenis pertanyaan</label><select id="hq_k"><option value="mcq">Pilihan ganda</option><option value="short">Isian</option></select>
      <label>Pertanyaan</label><input id="hq_q" placeholder="Tulis pertanyaan">
      <label>Pilihan (pisah koma, hanya untuk pilihan ganda)</label><input id="hq_o" placeholder="A, B, C">
      <label>Jawaban benar (alternatif: pisah |)</label><input id="hq_a" placeholder="A">
      <label>Poin per pertanyaan</label><input id="hq_p" type="number" value="10">
      <button onclick="A.addQuestion()">Tambah pertanyaan</button>
      <button onclick="A.saveSingle()">Simpan pengaturan</button>
      <button class="s" onclick="A.closeEdit()">Tutup</button>`);
  }
  
  if(g.kind==='manual') {
    return card(`<h2>Detail game (manual): ${esc(g.title)}</h2>
      <p class="mut">Tuliskan aturan, poin, hukuman, atau instruksi di bawah ini. Teks ini akan dibaca oleh peserta saat game dimulai.</p>
      <label>Detail Instruksi / Aturan</label>
      <textarea id="hg_prompt" placeholder="Tulis aturan di sini..." style="width:100%; min-height:120px; padding:10px; border:2px solid var(--ln); border-radius:10px; background:var(--bg); color:var(--ink); font-family:inherit; box-sizing:border-box;">${esc(ans.prompt||'')}</textarea>
      ${settings}
      <button onclick="A.saveSingle()">Simpan</button>
      <button class="s" onclick="A.closeEdit()">Tutup</button>`);
  }

  const optsTxt=Array.isArray(ans.options)?ans.options.join(', '):'';
  const hintsTxt=Array.isArray(ans.hints)?ans.hints.join(' | '):'';
  const actorTxt=g.actor_id||'';

  let fields = '';
  if (g.kind === 'mcq') {
      fields = `
        <label>Pertanyaan (Soal)</label>
        <input id="hg_prompt" value="${esc(ans.prompt||'')}" placeholder="Contoh: She ___ to campus every day.">
        <label>Pilihan Jawaban (Pisahkan dengan koma)</label>
        <input id="hg_opts" value="${esc(optsTxt)}" placeholder="go, goes, going">
        <label>Jawaban Benar (Harus sama dengan salah satu pilihan)</label>
        <input id="hg_ans" value="${esc(ans.answer||'')}" placeholder="goes">
      `;
  } else if (g.kind === 'short') {
      fields = `
        <label>Pertanyaan (Soal)</label>
        <input id="hg_prompt" value="${esc(ans.prompt||'')}" placeholder="Contoh: Past tense of bring?">
        <label>Jawaban Benar (Alternatif: pisah dengan |)</label>
        <input id="hg_ans" value="${esc(ans.answer||'')}" placeholder="brought|bringed">
      `;
  } else if (g.kind === 'charades') {
      fields = `
        <label>Kata yang diperagakan (Hanya terlihat oleh peraga)</label>
        <input id="hg_prompt" value="${esc(ans.prompt||'')}" placeholder="Contoh: swimming">
        <label>Jawaban Benar (Tebakan peserta)</label>
        <input id="hg_ans" value="${esc(ans.answer||'')}" placeholder="swimming">
        <label>UUID Player Peraga (Ambil dari tab Pemain)</label>
        <input id="hg_actor" value="${esc(actorTxt)}" placeholder="uuid pemain">
      `;
  } else if (g.kind === 'find') {
      fields = `
        <label>Pertanyaan Pembuka (Opsional, misal: "Cari kertas ini!")</label>
        <input id="hg_prompt" value="${esc(ans.prompt||'')}" placeholder="Temukan aku!">
        <label>Hint Lokasi (Pisahkan dengan |)</label>
        <input id="hg_hints" value="${esc(hintsTxt)}" placeholder="Dekat tempat berteduh | Ada air di dekatnya">
        <label>Jawaban Benar (Tertulis di kertas fisik)</label>
        <input id="hg_ans" value="${esc(ans.answer||'')}" placeholder="umbrella">
      `;
  }

  return card(`<h2>Detail game (${g.kind}): ${esc(g.title)}</h2>
    <p class="mut">Isi detail di bawah, lalu klik Simpan.</p>
    ${fields}
    ${settings}
    <button onclick="A.saveSingle()">Simpan</button>
    <button class="s" onclick="A.closeEdit()">Tutup</button>`);
}
function hostGameCard(g){
  const parties=(D.parties[g.id]||[]);
  const st=g.status,parts=[];
  const hasContent=g.kind==='manual'||g.kind==='quiz'||(D.gameAns[g.id]&&D.gameAns[g.id].answer);
  parts.push(`<div class="row"><b>${esc(g.title)}</b><span>${badge(g.quest_type==='side'?'Side':'Main')} ${badge(g.kind)}${g.timer_seconds?' '+badge('⏱ '+g.timer_seconds+'s'):''}${st==='live'?' '+badge('live','c'):''}${st==='ended'?' '+badge('selesai'):''}${g.party_enabled?' '+badge('party'):''}</span></div>`);
  if(st==='draft'){
    if(!hasContent)parts.push('<p class="err">⚠ Detail game belum diisi. Klik Edit untuk mengisi pertanyaan/jawaban/hint.</p>');
    parts.push(`<button onclick="A.startGame(${g.id})"${hasContent?'':' disabled'}>▶ Mulai</button>`);
    parts.push(`<button class="s" onclick="A.editGame(${g.id})">Edit</button>`);
  } else if(st==='live'){
    parts.push(`<button class="s" onclick="A.endGame(${g.id})">⏹ Selesai (hentikan game)</button>`);
    if(g.kind==='find')parts.push(`<button class="s" onclick="A.revealHint(${g.id})">Hint berikutnya (${g.hints_shown})</button>`);
    if(g.kind==='manual'||g.kind==='charades'){
      const players=D.players.filter(p=>!D.subs[g.id+'|'+p.id]);
      if(players.length)parts.push(`<label>Beri poin manual ke</label><select id="aw${g.id}">${players.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><button onclick="A.award(${g.id})">Beri poin</button>`);
    }
    if(g.party_enabled){
      parts.push('<hr><h3>Party</h3>');
      if(!parties.length)parts.push('<p class="mut">Belum ada party.</p>');
      parties.forEach(p=>{
        const members=D.partyMembers[p.id]||[];
        const names=members.map(m=>{const pp=D.players.find(y=>y.id===m.player_id);return (pp?pp.name:'?')+(m.agreed?'':' (belum setuju)')}).join(', ');
        const ready=members.length&&members.every(m=>m.agreed)&&!p.finalized;
        parts.push(`<div class="row" style="padding:4px 0;border-bottom:1px solid var(--ln)"><span>${esc(names)}</span>
          <span>${ready?`<button onclick="A.finalizeParty(${g.id},${p.id})">Menang + poin</button>`:'<span class="mut">—</span>'}
          <button class="d" onclick="A.hostDeleteParty(${p.id})">${cf==='p'+p.id?'Yakin?':'Hapus'}</button></span></div>`);
      });
      const inParty=new Set();parties.forEach(p=>(D.partyMembers[p.id]||[]).forEach(m=>inParty.add(m.player_id)));
      const avail=D.players.filter(p=>!inParty.has(p.id));
      if(avail.length>=2){
        parts.push(`<div style="margin-top:8px"><button onclick="A.toggleManualParty(${g.id})">${gp==='party_'+g.id?'Tutup form':'Buat party manual'}</button>
          <button onclick="A.randomParties(${g.id})">Acak semua party</button></div>`);
        if(gp==='party_'+g.id){
          parts.push(`<div class="card" style="margin-top:8px">
            <p>Centang anggota party (minimal 2, maks ${g.party_max}):</p>
            ${avail.map(p=>`<label><input type="checkbox" class="pmsel_${g.id}" value="${p.id}"> ${esc(p.name)}</label>`).join('')}
            <button onclick="A.createPartyManual(${g.id})">Buat party</button>
          </div>`);
        }
      }
    }
  }
  parts.push(`<button class="d" onclick="A.delGame(${g.id})">${cf==='g'+g.id?'Yakin hapus?':'Hapus game'}</button>`);
  return card(parts.join(''));
}

function hostTeamsView(){
  let t = {};
  D.players.forEach(p => {
    const tm = p.team || 0;
    if(!t[tm]) t[tm] = [];
    t[tm].push(p);
  });
  let h = `<h2>Pembagian Tim</h2><p class="mut">Tim terlihat oleh peserta.</p>
    <label>Jumlah tim</label><input id="nt" type="number" value="2">
    <button onclick="A.randTeams()">Acak Tim</button>
    <button onclick="A.randTeamsBal()">Acak Tim (Gender Seimbang)</button>
    <button class="s" onclick="A.clearTeams()">Hapus Tim</button>`;
  let list = '';
  Object.keys(t).sort((a,b)=>a-b).forEach(k => {
    if(k==='0') return;
    list += `<div class="card"><h3>Tim ${k}</h3>` + t[k].map(p => `
      <div class="row"><span>${esc(p.name)}</span>
      <select onchange="A.assignTeam('${p.id}', this.value)">
        <option value="0">Tanpa Tim</option>
        ${Array.from({length:10},(_,i)=>i+1).map(i=>`<option value="${i}"${p.team===i?' selected':''}>Tim ${i}</option>`).join('')}
      </select></div>`).join('') + `</div>`;
  });
  if(t['0'] && t['0'].length){
    list += `<div class="card"><h3>Tanpa Tim</h3>` + t['0'].map(p => `
      <div class="row"><span>${esc(p.name)}</span>
      <select onchange="A.assignTeam('${p.id}', this.value)">
        <option value="0">Tanpa Tim</option>
        ${Array.from({length:10},(_,i)=>i+1).map(i=>`<option value="${i}"${p.team===i?' selected':''}>Tim ${i}</option>`).join('')}
      </select></div>`).join('') + `</div>`;
  }
  return card(h) + list;
}
function hostGroupsView(){
  let h = `<h2>Pembagian Grup</h2><p class="mut">Grup TIDAK terlihat oleh peserta.</p>
    <label>Jumlah grup</label><input id="ngr" type="number" value="2">
    <button onclick="A.randGroups()">Acak Grup</button>
    <button onclick="A.randGroupsBal()">Acak Grup (Gender Seimbang)</button>`;
  let list = '';
  D.groups.forEach(g => {
    const members = D.groupMembers.filter(m=>m.group_id===g.id).map(m=>D.players.find(p=>p.id===m.player_id)).filter(Boolean);
    const nonMembers = D.players.filter(p => !D.groupMembers.some(m => m.player_id === p.id)); 
    list += `<div class="card">
      <h3>${esc(g.name)}</h3>
      ${members.map(p=>`<div class="row"><span>${esc(p.name)}</span><button class="s" style="padding:4px 8px;font-size:0.8rem" onclick="A.removeFromGroup(${g.id}, '${p.id}')">Hapus</button></div>`).join('')}
      ${nonMembers.length ? `<div class="row" style="margin-top:8px">
        <select id="add_g_${g.id}">
          ${nonMembers.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}
        </select>
        <button onclick="A.addToGroup(${g.id}, val('add_g_${g.id}'))">Tambah</button>
      </div>` : ''}
    </div>`;
  });
  return card(h) + list;
}

function hostView(){
  const tb=(t,l)=>`<button class="${tab===t?'':'s'}" onclick="A.tab('${t}')">${l}</button>`;let b='';
  if(tab==='game'){
    b=`<button onclick="A.newToggle()">${gp==='new'?'Tutup form':'+ Game baru'}</button>`+hostNewGame()+hostGameForm()+
      (D.games.map(hostGameCard).join('')||card('<p class="mut">Belum ada game.</p>'));
  } else if(tab==='pl'){
    b=card(`<h2>Pemain (${D.players.length})</h2><table>`+D.players.map(x=>`<tr>
      <td style="display:flex;gap:6px;align-items:center">${avatar(x.avatar,null,32)}<span><b>${esc(x.name)}</b><div class="mut">${esc((D.priv[x.id]||{}).real_name||'')}</div><span class="mut" style="font-size:.65rem">ID: ${x.id}</span></span></td>
      <td><input type="number" value="${x.score}" aria-label="Skor ${esc(x.name)}" onchange="A.sc('${x.id}',this.value)"></td>
      <td><button class="d" onclick="A.del('${x.id}')">${cf===x.id?'Yakin?':'Hapus'}</button></td></tr>`).join('')+'</table>');
  } else if(tab==='team'){
    b=hostTeamsView();
  } else if(tab==='grp'){
    b=hostGroupsView();
  } else if(tab==='cfg'){
    b = card(`<h2>Pengaturan Pemenang & Kalah</h2>
      <label>Jumlah Pemenang (Hadiah)</label>
      <input id="cw" type="number" value="${D.settings?D.settings.winners:3}">
      <label>Jumlah Hampir Menang</label>
      <input id="caw" type="number" value="${D.settings?D.settings.almost_winners:1}">
      <label>Jumlah Hampir Kalah</label>
      <input id="cal" type="number" value="${D.settings?D.settings.almost_losers:1}">
      <label>Jumlah Kalah (Hukuman)</label>
      <input id="cl" type="number" value="${D.settings?D.settings.losers:5}">
      <button onclick="A.saveSettings()">Simpan</button>
    `);
  } else if(tab==='nt'){
    const nt = D.notif.map(n=>`<div class="row" style="padding:4px 0;border-bottom:1px solid var(--ln)"><span>${esc(n.message)}</span><button class="d" onclick="A.delNotif(${n.id})">Hapus</button></div>`).join('');
    b = card('<h2>Kirim notifikasi</h2><input id="nm" placeholder="Pesan untuk semua player"><p id="err" class="err"></p><button onclick="A.send()">Kirim</button>') + 
        card('<div class="row"><h2>Riwayat</h2><button class="d" onclick="A.delAllNotif()">Hapus Semua</button></div>' + (nt || '<p class="mut">Belum ada notifikasi.</p>'));
  }
  return `<div class="row"><h1>Cheat (Host)</h1><button class="s" onclick="A.out()">Keluar</button></div>
    <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px">
      ${tb('game','Game')}${tb('pl','Pemain')}${tb('team','Tim')}${tb('grp','Grup')}${tb('cfg','Prize')}${tb('nt','Notifikasi')}
    </div>${b}`;
}
function home(){
 if(mode==='lp')return form('Masuk sebagai Player','<input id="n" placeholder="Nama player"><input id="p" type="password" inputmode="numeric" placeholder="Password">','Masuk','login');
 if(mode==='rg')return form('Daftar Player baru','<input id="r" placeholder="Nama asli lengkap"><input id="n" placeholder="Nama player (unik)"><input id="p" inputmode="numeric" maxlength="11" placeholder="Password: 11 angka">'+avForm(),'Daftar','reg');
 if(mode==='lh')return form('Masuk sebagai Host','<input id="n" type="email" placeholder="Email Host"><input id="p" type="password" placeholder="Password">','Masuk','hl');
 if(mode==='st')return setting();if(mode==='sv')return spec();return title()}
function render(){
  if(me&&me.role==='player'){
    D.games.forEach(g=>{
      if(g.kind==='quiz'&&g.my_quiz&&!g.my_quiz.done&&!g._q){
        sb.rpc('get_quiz_current',{p_game_id:g.id}).then(r=>{
          if(!r.error&&r.data&&r.data.q){g._q=r.data.q;render()}
        }).catch(()=>{});
      }
    });
  }
  $('#app').innerHTML=!me?home():me.role==='host'?hostView():playerView();
  i18n($('#app'));
}
applySet();
sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&me){me=null;mode='home';render()}});
enter();setInterval(bump,30000);
