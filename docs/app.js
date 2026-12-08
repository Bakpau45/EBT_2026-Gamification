const C=window.EBT_CONFIG||{};
if(!C.SUPABASE_URL||/ISI-DENGAN/.test(C.SUPABASE_URL+C.SUPABASE_ANON_KEY)){document.getElementById('app').innerHTML='<p>config.js belum diisi.</p>';throw new Error('config')}
const sb=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_ANON_KEY);
let lang='en',theme='light',mode='home',me=null,pv='rank',tab='pl',dv=null,cf='',seen=0,rt=null,tmr=0,D={players:[],notif:[],priv:{}};
try{const x=JSON.parse(localStorage.getItem('ebt_set'));if(x){lang=x.lang||'en';theme=x.theme||'light'}}catch(e){}
Object.assign(EN,{'Nama player maksimal 24 karakter.':'Player name must be 24 characters or fewer.','Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.':'Too many attempts. Wait a moment and try again.','Email atau password Host salah.':'Wrong Host email or password.','Akun ini bukan Host.':'This account is not a Host.','Memuat...':'Loading...'});
async function emailFor(n){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(n.trim().toLowerCase()));return 'p'+Array.from(new Uint8Array(d)).map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,32)+'@'+(C.EMAIL_DOMAIN||'ebt-quest.app')}
async function loadData(){const q=[sb.from('players').select('id,name,avatar,score').order('score',{ascending:false}).order('name')];
 if(me){q.push(sb.from('notifications').select('id,message,created_at').order('id',{ascending:false}).limit(50));if(me.role==='host')q.push(sb.from('player_private').select('id,real_name'))}
 const r=await Promise.all(q);D.players=r[0].data||[];if(me){D.notif=r[1].data||[];D.priv={};((r[2]&&r[2].data)||[]).forEach(p=>D.priv[p.id]=p)}}
function live(){if(rt)sb.removeChannel(rt);rt=sb.channel('ebt').on('postgres_changes',{event:'*',schema:'public',table:'players'},bump).on('postgres_changes',{event:'*',schema:'public',table:'notifications'},bump).subscribe()}
function bump(){clearTimeout(tmr);tmr=setTimeout(async()=>{await loadData();if(!/INPUT|SELECT/.test(document.activeElement.tagName))render()},300)}
async function enter(){const{data:{session}}=await sb.auth.getSession();
 if(!session){me=null;await loadData();live();return render()}
 const h=await sb.rpc('is_host');me={id:session.user.id,role:h.data===true?'host':'player'};mode='home';await loadData();
 if(me.role==='player'&&!D.players.some(x=>x.id===me.id)){await sb.auth.signOut();me=null}
 seen=D.notif[0]?D.notif[0].id:0;live();render()}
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
 async out(){await sb.auth.signOut();me=null;mode='home';D.notif=[];D.priv={};await loadData();render()},
 pv(v){pv=v;if(v==='alert'&&D.notif[0])seen=D.notif[0].id;render()},ok(){seen=D.notif[0].id;render()},tab(t){tab=t;render()},
 async sc(id,v){await sb.from('players').update({score:+v||0}).eq('id',id)},
 async del(id){if(cf!==id){cf=id;return render()}await sb.rpc('host_delete_player',{p_id:id});cf='';await loadData();render()},
 async send(){const m=val('nm').trim();if(!m)return;const r=await sb.from('notifications').insert({message:m});if(r.error)return A.er(r.error.message);await loadData();render()}
};
function rank(L,me2){return card('<h2>Peringkat</h2>'+L.map((x,i)=>`<div class="row ${x.id===me2?'me':''}"><span style="display:flex;align-items:center;gap:6px">${avatar(x.avatar,null,36)}${i+1}. ${esc(x.name)}</span><b>${x.score}</b></div>`).join(''))}
function nl(){return card('<h2>Riwayat Notifikasi</h2>'+(D.notif.map(n=>`<div class="row" style="padding:4px 0;border-bottom:1px solid var(--ln)"><span>${esc(n.message)}</span><span class="mut">${new Date(n.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span></div>`).join('')||'<p class="mut">Belum ada notifikasi.</p>'))}
function spec(){return `<div class="row"><h1>Spectator</h1><button class="s" onclick="A.go('home')">Kembali</button></div>`+rank(D.players,null)}
function playerView(){const i=D.players.findIndex(x=>x.id===me.id),u=D.players[i];if(!u)return card('<p class="mut">Memuat...</p>');
 const n0=D.notif[0],b=(v,l)=>`<button class="${pv===v?'':'s'}" onclick="A.pv('${v}')">${l}</button>`;
 return(n0&&n0.id>seen?`<div class="toast" role="status">${esc(n0.message)} <button class="s" onclick="A.ok()">Tutup</button></div>`:'')+
  card(`<div class="row"><b>${esc(u.name)}</b><button class="s" onclick="A.out()">Keluar</button></div><div style="text-align:center">${avatar(u.avatar,null,110)}</div><div class="big">${u.score}</div><div class="mut">Peringkat ${i+1} dari ${D.players.length}</div>`)+b('rank','Ranking')+b('alert','Alert')+(pv==='alert'?nl():rank(D.players,me.id))}
function hostView(){const tb=(t,l)=>`<button class="${tab===t?'':'s'}" onclick="A.tab('${t}')">${l}</button>`;let b;
 if(tab==='pl')b=card(`<h2>Pemain (${D.players.length})</h2><table>`+D.players.map(x=>`<tr><td style="display:flex;gap:6px;align-items:center">${avatar(x.avatar,null,32)}<span><b>${esc(x.name)}</b><div class="mut">${esc((D.priv[x.id]||{}).real_name||'')}</div></span></td><td><input type="number" value="${x.score}" aria-label="Skor ${esc(x.name)}" onchange="A.sc('${x.id}',this.value)"></td><td><button class="d" onclick="A.del('${x.id}')">${cf===x.id?'Yakin?':'Hapus'}</button></td></tr>`).join('')+'</table>');
 else b=card('<h2>Kirim notifikasi</h2><input id="nm" placeholder="Pesan untuk semua player"><p id="err" class="err"></p><button onclick="A.send()">Kirim</button>')+nl();
 return `<div class="row"><h1>Cheat</h1><button class="s" onclick="A.out()">Keluar</button></div><div>${tb('pl','Pemain')}${tb('nt','Notifikasi')}</div>${b}<p class="mut">Game, quiz, tim, grup, dan fitur lain menyusul di tahap berikutnya.</p>`}
function home(){
 if(mode==='lp')return form('Masuk sebagai Player','<input id="n" placeholder="Nama player"><input id="p" type="password" inputmode="numeric" placeholder="Password">','Masuk','login');
 if(mode==='rg')return form('Daftar Player baru','<input id="r" placeholder="Nama asli lengkap"><input id="n" placeholder="Nama player (unik)"><input id="p" inputmode="numeric" maxlength="11" placeholder="Password: 11 angka">'+avForm(),'Daftar','reg');
 if(mode==='lh')return form('Cheat','<input id="n" type="email" placeholder="Email Host"><input id="p" type="password" placeholder="Password">','Masuk','hl');
 if(mode==='st')return setting();if(mode==='sv')return spec();return title()}
function render(){$('#app').innerHTML=!me?home():me.role==='host'?hostView():playerView();i18n($('#app'))}
applySet();sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&me){me=null;mode='home';render()}});
enter();setInterval(bump,30000);
