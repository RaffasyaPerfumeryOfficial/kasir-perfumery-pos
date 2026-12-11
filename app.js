"use strict";
const STORAGE_KEY = "pos-robokasir-v1";
const NON_CASH = ["EDC-BRI", "EDC-BCA", "QR-SPAY", "QR-GOPAY"];
const TIER_RATE = { Silver: 0.05, Gold: 0.10, Platinum: 0.30 };
const EXPENSE_CATEGORY_GUIDE = [
  ["Biaya Personalia","Gaji, lembur, tunjangan, BPJS"],
  ["Biaya Operasional","ATK, perlengkapan kantor, konsumsi"],
  ["Biaya Transportasi","BBM, parkir, tol, perjalanan dinas"],
  ["Biaya Pemeliharaan","Perbaikan mesin, kendaraan, gedung"],
  ["Biaya Utilitas","Listrik, air, internet, telepon"],
  ["Biaya Sewa","Sewa gedung, kendaraan, peralatan"],
  ["Biaya Marketing","Iklan, promosi, sponsorship"],
  ["Biaya Administrasi","Materai, perizinan, administrasi bank"],
  ["Biaya Logistik","Pengiriman, ekspedisi, bongkar muat"],
  ["Biaya Pajak","PPh dan pajak terkait perusahaan"],
  ["Biaya Keuangan","Bunga pinjaman dan biaya pendanaan"],
  ["Biaya Lain-lain","Pengeluaran insidental lainnya"]
];
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const uid = (p="id") => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = v => "Rp" + Math.round(Number(v)||0).toLocaleString("id-ID");
const num = v => Number(String(v ?? "").replace(/[^0-9.-]/g,"")) || 0;
const todayKey = (d=new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const sameDay = (a,b=new Date()) => todayKey(new Date(a)) === todayKey(b);
const fmtDate = v => new Date(v).toLocaleString("id-ID",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
const fmtDay = v => new Date(v).toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"});

function defaultState(){
  return {
    setupDone:false, branches:[], outlets:[], session:null, mode:"admin", view:"dashboard",
    categories:["Minuman","Makanan","Sembako","Perawatan","Tanpa Kategori"],
    expenseCategories:EXPENSE_CATEGORY_GUIDE.map(x=>x[0]),
    products:{}, employees:[], members:[
      {id:"member-1",code:"MBR001",name:"Sari",phone:"081234567890",tier:"Gold",points:37500,pointsYear:new Date().getFullYear(),status:"Aktif"},
      {id:"member-2",code:"MBR002",name:"Budi Santoso",phone:"081298765432",tier:"Silver",points:12500,pointsYear:new Date().getFullYear(),status:"Aktif"},
      {id:"member-3",code:"MBR003",name:"Rena",phone:"081377788899",tier:"Platinum",points:82000,pointsYear:new Date().getFullYear(),status:"Aktif"}
    ],
    transactions:[], expenses:[], shifts:[], attendance:[], carts:{}, briefing:{},
    chat:[{role:"ai",html:"Halo, saya <strong>Admin AI</strong>. Tanyakan stok, kode transaksi, omset, pengeluaran, Void, atau absensi."}],
    roboHidden:false, roboMood:"", roboText:"Halo! Saya RoboKasir. Klik saya untuk Tanya Admin AI."
  };
}
let state = loadState();
let ui = {
  authScreen: state.setupDone ? "login" : "setup", loginBranch:"", loginOutlet:"",
  search:"", searchVisible:false, employeeId:"", memberId:"", discountType:"persen", discountValue:0,
  payType:"Tunai", payMethod:"EDC-BRI", received:0, splitCash:0, splitMethod:"QR-GOPAY", redeemPoints:0,
  productTab:"master", editingProductId:"", editingMemberId:"", editingEmployeeId:"",
  reportTab:"Penjualan", reportFrom:"", reportTo:"", reportMethod:"Semua", reportStatus:"Semua",
  closeStep:0, closeCounts:{}, lastReceiptId:"", aiDraft:"", expenseDraft:{}, expenseReturnModal:false
};
function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const merged = {...defaultState(), ...parsed};
    const year = new Date().getFullYear();
    merged.members = (merged.members||[]).map(m => m.pointsYear === year ? m : {...m,points:0,pointsYear:year});
    const guideNames = EXPENSE_CATEGORY_GUIDE.map(x=>x[0]);
    const customExpenseCategories = (merged.expenseCategories||[]).filter(c=>!guideNames.some(g=>g.toLowerCase()===String(c).toLowerCase()) && !["Parkir","Beli ATK","Transportasi","Perlengkapan Outlet","Lainnya"].includes(c));
    merged.expenseCategories = [...guideNames, ...customExpenseCategories];
    return merged;
  }catch{ return defaultState(); }
}
function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(toast._timer); toast._timer=setTimeout(()=>t.classList.remove("show"),3200); }
function currentBranch(){ return state.branches.find(b=>b.id===state.session?.branchId); }
function currentOutlet(){ return state.outlets.find(o=>o.id===state.session?.outletId); }
function outletProducts(outletId=state.session?.outletId){ return state.products[outletId] || []; }
function outletEmployees(outletId=state.session?.outletId){ return state.employees.filter(e=>e.outletId===outletId); }
function activeShift(outletId=state.session?.outletId){ return state.shifts.find(s=>s.outletId===outletId && !s.closedAt); }
function cart(){ const id=state.session?.outletId; if(!state.carts[id]) state.carts[id]=[]; return state.carts[id]; }
function setRobo(text,mood=""){ state.roboText=text; state.roboMood=mood; save(); const b=$(".robo-bubble"); const r=$(".robo"); if(b)b.textContent=text; if(r)r.className=`robo ${mood}`; const w=$(".robo-wrap"); if(w){w.classList.add("show-bubble"); setTimeout(()=>w.classList.remove("show-bubble"),4500);} }
function sampleProducts(){
  const rows=[
    ["Air Mineral 600ml","ABC",2500,3000,120,"Minuman"],["Kopi Sachet","ABC",1325,2000,85,"Minuman"],
    ["Teh Botol 450ml","ABC",4200,5000,64,"Minuman"],["Indomie Goreng","MKN",2900,3500,150,"Makanan"],
    ["Beras Premium 5kg","SBK",61000,68000,18,"Sembako"],["Gula Pasir 1kg","SBK",14500,16000,42,"Sembako"],
    ["Minyak Goreng 1L","SBK",16500,18000,9,"Sembako"],["Sabun Mandi","PRW",3800,5000,73,"Perawatan"],
    ["Sampo Sachet","PRW",900,2000,210,"Perawatan"],["Tisu Wajah","PRW",7200,8000,16,"Perawatan"],
    ["Bonus Stiker","BONUS",500,0,300,"Tanpa Kategori"],["Cokelat Batang","MKN",8500,15000,27,"Makanan"]
  ];
  return rows.map((r,i)=>({id:uid("produk"),name:r[0],code:r[1],cost:r[2],price:r[3],stock:r[4]+(i%3),category:r[5],status:"Aktif"}));
}
function seedOutletData(outlet){
  if(!state.products[outlet.id]) state.products[outlet.id]=sampleProducts();
  if(!state.employees.some(e=>e.outletId===outlet.id)){
    [["07.00–15.00","Budi","1234"],["07.00–15.00","Anggi","2345"],["15.00–22.00","Rena","3456"]].forEach(x=>{
      state.employees.push({id:uid("karyawan"),shift1:x[0],name:x[1],branchId:outlet.branchId,outletId:outlet.id,pin:x[2],status:"Libur",lastIn:"",lastOut:""});
    });
  }
}
function createSampleSetup(){
  if(!state.branches.length){
    const b1={id:uid("cabang"),name:"Cabang Jakarta"}; const b2={id:uid("cabang"),name:"Cabang Bandung"};
    state.branches.push(b1,b2);
    const o1={id:uid("outlet"),branchId:b1.id,name:"Outlet Kemang",head:"Kepala Kemang",password:"admin123",address:"Jl. Kemang Raya No. 10",phone:"021-5550101"};
    const o2={id:uid("outlet"),branchId:b1.id,name:"Outlet Tebet",head:"Kepala Tebet",password:"admin123",address:"Jl. Tebet Raya No. 25",phone:"021-5550102"};
    const o3={id:uid("outlet"),branchId:b2.id,name:"Outlet Dago",head:"Kepala Dago",password:"admin123",address:"Jl. Ir. H. Juanda No. 8",phone:"022-5550103"};
    state.outlets.push(o1,o2,o3); [o1,o2,o3].forEach(seedOutletData);
  }
  state.setupDone=true; save(); ui.authScreen="login"; render(); toast("Data contoh siap. Password Kepala Outlet contoh: admin123");
}
function roundSellingPrice(value){
  const v=Number(value)||0;
  if(v>=500 && v<2000)return 2000;
  if(v>2000 && v<2500)return 2500;
  if(v>2500 && v<3000)return 3000;
  if(v>3000 && v<3300)return 3300;
  if(v>3300 && v<3500)return 3500;
  if(v>3500 && v<4000)return 4000;
  if(v>4000 && v<5000)return 5000;
  if(v>5000 && v<8000)return 8000;
  if(v>8000 && v<=10000)return 15000;
  return Math.round(v);
}
function txTotals(tx){ return tx.total; }
function outletTransactions(outletId=state.session?.outletId){ return state.transactions.filter(t=>t.outletId===outletId); }
function shiftTransactions(shift=activeShift()){ return shift ? state.transactions.filter(t=>t.shiftId===shift.id) : []; }
function balances(shift=activeShift()){
  if(!shift)return {opening:0,cash:0,nonCash:0,byMethod:Object.fromEntries(NON_CASH.map(m=>[m,0])),expenses:0};
  const txs=shiftTransactions(shift);
  const cashIn=txs.reduce((s,t)=>s+(t.payment.cash||0),0);
  const voidCash=txs.filter(t=>t.status==="Void").reduce((s,t)=>s+(t.payment.cash||0),0);
  const expenses=state.expenses.filter(e=>e.shiftId===shift.id).reduce((s,e)=>s+e.amount,0);
  const byMethod={}; NON_CASH.forEach(m=>{byMethod[m]=txs.reduce((s,t)=>s+(t.payment.nonCashMethod===m?t.payment.nonCash:0),0)-txs.filter(t=>t.status==="Void").reduce((s,t)=>s+(t.payment.nonCashMethod===m?t.payment.nonCash:0),0);});
  return {opening:shift.opening,cash:shift.opening+cashIn-expenses-voidCash,nonCash:Object.values(byMethod).reduce((a,b)=>a+b,0),byMethod,expenses};
}
function salesBetween(start,end,outletId=state.session?.outletId){
  return state.transactions.filter(t=>t.outletId===outletId && t.status==="Berhasil" && new Date(t.createdAt)>=start && new Date(t.createdAt)<=end);
}
function omzetBetween(start,end){ return salesBetween(start,end).reduce((s,t)=>s+t.total,0); }
function recommendation(){
  const sold={}; outletTransactions().filter(t=>t.status==="Berhasil" && Date.now()-new Date(t.createdAt)<30*864e5).forEach(t=>t.items.forEach(i=>sold[i.name]=(sold[i.name]||0)+i.qty));
  const seed=todayKey().split("").reduce((s,c)=>s+c.charCodeAt(0),0);
  return outletProducts().filter(p=>p.status==="Aktif"&&p.stock>0&&p.price>0)
    .map((p,i)=>({p,score:p.stock*2+(p.stock*p.cost)/10000-(sold[p.name]||0)*3+((seed+i*17)%23)}))
    .sort((a,b)=>b.score-a.score).slice(0,10).map(x=>x.p);
}
function lowStock(){ return outletProducts().filter(p=>p.stock<20).sort((a,b)=>a.stock-b.stock); }

function render(){
  save();
  if(!state.session){ renderAuth(); return; }
  renderShell();
  maybeBriefing();
}
function renderAuth(){
  const app=$("#app");
  if(ui.authScreen==="setup" || !state.setupDone){
    app.innerHTML=`<main class="auth-wrap"><section class="auth-card">
      <div class="auth-hero"><span class="badge">🤖 RoboKasir · POS Retail</span><h1>Pengaturan awal outlet</h1>
      <p>Buat Cabang, Outlet, Kepala Outlet, dan password awal. Cabang atau outlet baru nantinya ditambahkan lewat pengaturan awal lagi tanpa mengubah data lama.</p>
      <div class="grid mt"><div class="badge">Master Produk terpisah per outlet</div><div class="badge">Kategori & Kategori Biaya semua outlet</div><div class="badge">Login hanya lewat Kepala Outlet</div></div></div>
      <div class="auth-form"><h2>Tambah Cabang & Outlet</h2><p class="muted">Isi data berikut, atau gunakan data contoh untuk langsung mencoba prototipe.</p>
      <form id="setup-form" class="grid mt">
        <div class="field"><label>Nama Cabang</label><input name="branch" required placeholder="Cabang Jakarta"></div>
        <div class="field"><label>Nama Outlet</label><input name="outlet" required placeholder="Outlet Kemang"></div>
        <div class="grid grid2"><div class="field"><label>Kepala Outlet</label><input name="head" required placeholder="Nama Kepala Outlet"></div>
        <div class="field"><label>Password Kepala Outlet</label><input name="password" type="password" required minlength="4" placeholder="Minimal 4 karakter"></div></div>
        <div class="grid grid2"><div class="field"><label>Alamat Outlet</label><input name="address" placeholder="Alamat untuk struk"></div>
        <div class="field"><label>No. Telepon</label><input name="phone" placeholder="021-..."></div></div>
        <button class="btn block">Simpan Pengaturan Awal</button>
        <button type="button" class="btn secondary block" data-action="sample-setup">Gunakan Data Contoh</button>
        ${state.setupDone?`<button type="button" class="btn ghost block" data-action="show-login">Kembali ke Login</button>`:""}
      </form>
      ${state.outlets.length?`<div class="mt"><h3>Terdaftar</h3>${state.outlets.map(o=>`<p class="small">• ${esc(state.branches.find(b=>b.id===o.branchId)?.name)} — ${esc(o.name)} — ${esc(o.head)}</p>`).join("")}</div>`:""}
      </div></section></main>`;
    return;
  }
  if(!ui.loginBranch) ui.loginBranch=state.branches[0]?.id||"";
  const outlets=state.outlets.filter(o=>o.branchId===ui.loginBranch);
  if(!outlets.some(o=>o.id===ui.loginOutlet)) ui.loginOutlet=outlets[0]?.id||"";
  const outlet=state.outlets.find(o=>o.id===ui.loginOutlet);
  app.innerHTML=`<main class="auth-wrap"><section class="auth-card">
    <div class="auth-hero"><span class="badge">🤖 RoboKasir tanpa suara</span><h1>POS Retail yang membantu kasir.</h1>
    <p>Pilih Cabang, pilih Outlet yang terdaftar sesuai cabang, lalu login berdasarkan Kepala Outlet dan passwordnya. Akses Admin terkunci pada outlet terpilih.</p>
    <p class="small">Data contoh: password <strong>admin123</strong>. PIN karyawan contoh Budi 1234, Anggi 2345, Rena 3456.</p></div>
    <div class="auth-form"><h2>Login Kepala Outlet</h2><p class="muted">Tidak ada login Owner/Admin pusat terpisah.</p>
    <form id="login-form" class="grid mt">
      <div class="field"><label>1. Pilih Cabang</label><select id="login-branch">${state.branches.map(b=>`<option value="${b.id}" ${b.id===ui.loginBranch?"selected":""}>${esc(b.name)}</option>`).join("")}</select></div>
      <div class="field"><label>2. Pilih Outlet</label><select id="login-outlet">${outlets.map(o=>`<option value="${o.id}" ${o.id===ui.loginOutlet?"selected":""}>${esc(o.name)}</option>`).join("")}</select></div>
      <div class="field"><label>3. Kepala Outlet</label><select id="login-head"><option value="${esc(outlet?.head||"")}">${esc(outlet?.head||"Belum ada Kepala Outlet")}</option></select></div>
      <div class="field"><label>4. Password Kepala Outlet</label><input name="password" type="password" required autocomplete="current-password" placeholder="Masukkan password"></div>
      <button class="btn block">Login</button>
      <button type="button" class="btn ghost block" data-action="show-setup">Pengaturan Awal / Tambah Cabang-Outlet</button>
    </form></div></section></main>`;
}
const ADMIN_MENU=[["dashboard","🏠 Dashboard"],["ai","🤖 Tanya Admin AI"],["kasir","🧾 Kasir"],["riwayat","↩️ Riwayat Transaksi"],["produk","📦 Produk"],["member","⭐ Master Anggota"],["pengeluaran","💸 Pengeluaran"],["karyawan","👥 Karyawan & Absensi"],["cabang","🏬 Cabang & Outlet"],["laporan","📊 Laporan"],["animasi","✨ Animasi AI"],["pengaturan","⚙️ Pengaturan"]];
const CASHIER_MENU=[["dashboard","🏠 Dashboard"],["ai","🤖 Tanya Admin AI terbatas"],["kasir","🧾 Kasir"],["riwayat","↩️ Riwayat Transaksi"],["absensi","🕘 Absensi Karyawan"],["tutup","🔒 Tutup Kasir"]];
function renderShell(){
  const menu=state.mode==="admin"?ADMIN_MENU:CASHIER_MENU;
  if(!menu.some(m=>m[0]===state.view)) state.view="dashboard";
  const shift=activeShift();
  $("#app").innerHTML=`<div class="shell">
    <aside class="sidebar"><div class="brand"><div class="brand-mark">🤖</div><div><strong>POS RoboKasir</strong><span>${esc(currentBranch()?.name)} · ${esc(currentOutlet()?.name)}</span></div></div>
    <nav class="nav">${menu.map(m=>`<button data-action="nav" data-view="${m[0]}" class="${state.view===m[0]?"active":""}">${m[1]}</button>`).join("")}</nav>
    <div class="side-note"><strong>${esc(currentOutlet()?.head)}</strong><br>Admin khusus outlet ini.<br>${shift?`Shift aktif sejak ${fmtDate(shift.startedAt)}`:"Shift belum dibuka."}</div></aside>
    <main class="main"><header class="topbar"><div><h1>${esc(menu.find(m=>m[0]===state.view)?.[1].replace(/^\S+\s/,"")||"Dashboard")}</h1>
    <p>${esc(currentBranch()?.name)} · ${esc(currentOutlet()?.name)} · ${state.mode==="admin"?"Mode Admin Outlet":"Mode Kasir terbatas"}</p></div>
    <div class="actions"><div class="segmented" aria-label="Mode tampilan"><button data-action="mode" data-mode="admin" class="${state.mode==="admin"?"active":""}">Admin</button><button data-action="mode" data-mode="kasir" class="${state.mode==="kasir"?"active":""}">Kasir</button></div>
    <button class="btn ghost" data-action="logout">Keluar</button></div></header>
    <section id="view">${viewHtml()}</section></main></div>
    ${state.roboHidden?"":`<div class="robo-wrap"><div class="robo-bubble">${esc(state.roboText)}</div>
      <button class="robo ${esc(state.roboMood)}" data-action="robo-click" aria-label="RoboKasir, buka Tanya Admin AI">
      <span class="antenna"></span><span class="head"><span class="eye left"></span><span class="eye right"></span><span class="mouth"></span></span>
      <span class="arm left"></span><span class="arm right"></span><span class="body"><span class="apron"></span></span>${state.roboMood==="celebrate"?'<span class="star">★</span>':""}</button></div>`}`;
}
function viewHtml(){
  switch(state.view){
    case "ai": return aiView(); case "kasir": return kasirView(); case "riwayat": return historyView();
    case "produk": return productView(); case "member": return memberView(); case "pengeluaran": return expenseView();
    case "karyawan": case "absensi": return employeeView(); case "cabang": return branchView();
    case "laporan": return reportView(); case "animasi": return animationView(); case "pengaturan": return settingsView();
    case "tutup": return closeView(); default: return dashboardView();
  }
}
function stat(label,value,sub=""){return `<article class="card stat"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></article>`;}
function dashboardView(){
  const shift=activeShift(), bal=balances(shift), rec=recommendation(), low=lowStock();
  const now=new Date(), startToday=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const today=salesBetween(startToday,now), omzet=today.reduce((s,t)=>s+t.total,0);
  const profit=today.reduce((s,t)=>s+t.items.reduce((x,i)=>x+(i.price-i.cost)*i.qty,0)-t.discount,0);
  const cashierCards=`<div class="grid grid3">${stat("Saldo Awal",money(bal.opening),shift?"Modal awal shift aktif":"Shift belum dibuka")}${stat("Saldo Tunai",money(bal.cash),"Termasuk pengeluaran & Void tunai")}${stat("Saldo Non-Tunai",money(bal.nonCash),NON_CASH.map(m=>`${m} ${money(bal.byMethod[m])}`).join(" · "))}</div>
  <div class="grid grid2 mt"><section class="card"><h2>Stok yang Harus Dijual</h2><p class="muted">Rekomendasi kombinasi AI, 10 nama barang, berubah tiap hari.</p>
  ${rec.length?`<ol>${rec.map(p=>`<li><strong>${esc(p.name)}</strong> <span class="muted">stok ${p.stock} · ${money(p.price)}</span></li>`).join("")}</ol>`:`<div class="empty">Belum ada rekomendasi.</div>`}</section>
  <section class="card"><h2>Stok yang Harus Di Order</h2><p class="muted">Produk dengan stok QTY kurang dari 20, termasuk 0 dan minus.</p>
  <button class="btn warn" data-action="low-stock">Lihat ${low.length} Produk</button>
  ${low.slice(0,5).map(p=>`<p>• ${esc(p.name)} — stok <strong>${p.stock}</strong></p>`).join("")}</section></div>`;
  if(state.mode==="kasir") return cashierCards;
  const voidToday=outletTransactions().filter(t=>t.status==="Void"&&sameDay(t.createdAt));
  const expensesToday=state.expenses.filter(e=>e.outletId===state.session.outletId&&sameDay(e.createdAt)).reduce((s,e)=>s+e.amount,0);
  return `<div class="grid grid4">${stat("Omset Hari Ini",money(omzet),`${today.length} transaksi berhasil`)}${stat("Laba Kotor Hari Ini",money(profit),"Setelah diskon transaksi")}${stat("Pengeluaran Hari Ini",money(expensesToday),"Tunai mengurangi Saldo Tunai")}${stat("Void Hari Ini",voidToday.length,money(voidToday.reduce((s,t)=>s+t.total,0)))}</div>
  <div class="mt">${cashierCards}</div>
  <div class="grid grid2 mt"><section class="card"><h2>Karyawan Outlet</h2>${outletEmployees().map(e=>`<p><strong>${esc(e.name)}</strong> <span class="pill ${e.status==="Masuk"?"ok":"warn"}">${e.status}</span> <span class="muted">${e.lastIn?fmtDate(e.lastIn):"Belum absensi"}</span></p>`).join("")}</section>
  <section class="card"><h2>Transaksi Terbaru</h2>${outletTransactions().slice().reverse().slice(0,6).map(t=>`<p><strong>${t.code}</strong> · ${money(t.total)} · ${esc(t.employeeName)} <span class="pill ${t.status==="Void"?"bad":"ok"}">${t.status}</span></p>`).join("")||'<div class="empty">Belum ada transaksi.</div>'}</section></div>`;
}

function cartSubtotal(){ return cart().reduce((s,i)=>s+i.price*i.qty,0); }
function cartDiscount(){ const sub=cartSubtotal(); return ui.discountType==="persen"?Math.min(sub,sub*num(ui.discountValue)/100):Math.min(sub,num(ui.discountValue)); }
function cartTotal(){ return Math.max(0,cartSubtotal()-cartDiscount()); }
function payableAfterPoints(){ return Math.max(0,cartTotal()-num(ui.redeemPoints)); }
function kasirView(){
  const shift=activeShift();
  if(!shift) return `<section class="card"><h2>Buka Shift Kasir</h2><p class="muted">Modal awal wajib diinput. Shift dibuka manual kapan saja, tidak mengikuti jadwal tetap.</p>
    <form id="open-shift-form" class="grid grid2 mt"><div class="field"><label>Modal Awal / Saldo Awal</label><input name="opening" type="number" min="0" required placeholder="Contoh: 200000"></div>
    <div class="field"><label>&nbsp;</label><button class="btn">Buka Shift</button></div></form></section>`;
  const employees=outletEmployees().filter(e=>e.status==="Masuk");
  const member=state.members.find(m=>m.id===ui.memberId);
  const total=cartTotal(), payable=payableAfterPoints();
  const results=ui.searchVisible&&ui.search ? outletProducts().filter(p=>p.status==="Aktif"&&p.name.toLowerCase().includes(ui.search.toLowerCase())).slice(0,12) : [];
  return `<div class="pos-layout"><section class="card"><div class="toolbar"><div><h2>Kasir</h2><p class="muted">Cari produk yang mengandung teks. Tanpa scan kode.</p></div>
    <button class="btn secondary" data-action="expense-modal">💸 Pengeluaran</button></div>
    <div class="field"><label>Pencarian Nama Barang</label><input id="product-search" value="${esc(ui.search)}" placeholder="Ketik nama barang, misalnya: kopi" autocomplete="off"></div>
    <div class="search-results">${results.map(p=>`<button class="search-item" data-action="add-cart" data-id="${p.id}"><span><strong>${esc(p.name)}</strong><br><span class="muted">${esc(p.code)} · ${esc(p.category)} · stok ${p.stock}</span></span><strong>${money(p.price)}</strong></button>`).join("")}</div>
    <h3 class="mt">Keranjang</h3><p class="muted small">Keranjang tetap ada setelah F5/refresh. Klik QTY untuk mengosongkan lalu isi ulang.</p>
    ${cart().length?cart().map((i,idx)=>`<div class="cart-line"><div><strong>${esc(i.name)}</strong><br><span class="muted">${money(i.price)} / item</span></div>
      <label class="small">QTY<input class="qty-input" data-index="${idx}" type="number" min="1" step="1" value="${i.qty}"></label>
      <label class="small">Nominal Item<input class="nominal-input" data-index="${idx}" type="number" min="0" value="${i.price*i.qty}"></label>
      <button class="icon-btn" title="Hapus item" data-action="remove-cart" data-index="${idx}">×</button></div>`).join(""):'<div class="empty">Keranjang kosong. Cari lalu klik produk.</div>'}
    <div class="grid grid2 mt"><div class="field"><label>Diskon</label><select id="discount-type"><option value="persen" ${ui.discountType==="persen"?"selected":""}>Persen (%)</option><option value="nominal" ${ui.discountType==="nominal"?"selected":""}>Nominal (Rp)</option></select></div>
    <div class="field"><label>Nilai Diskon</label><input id="discount-value" type="number" min="0" value="${ui.discountValue}"></div></div>
    <div class="summary-row"><span>Subtotal</span><strong>${money(cartSubtotal())}</strong></div>
    <div class="summary-row"><span>Diskon</span><strong>-${money(cartDiscount())}</strong></div>
    <div class="summary-row total"><span>Total</span><span>${money(total)}</span></div></section>

  <section class="card"><h2>Pembayaran</h2>
    <div class="grid">
      <div class="field"><label>Nama Karyawan (wajib, status Masuk)</label><select id="employee-select"><option value="">Pilih karyawan</option>${employees.map(e=>`<option value="${e.id}" ${e.id===ui.employeeId?"selected":""}>${esc(e.name)}</option>`).join("")}</select>
      ${employees.length?"":'<span class="small" style="color:var(--bad)">Belum ada karyawan Masuk. Lakukan Absensi Masuk dulu.</span>'}</div>
      <div class="field"><label>Anggota / Member (opsional)</label><select id="member-select"><option value="">Tanpa member</option>${state.members.filter(m=>m.status==="Aktif").map(m=>`<option value="${m.id}" ${m.id===ui.memberId?"selected":""}>${esc(m.code)} — ${esc(m.name)} (${m.tier}, ${m.points.toLocaleString("id-ID")} poin)</option>`).join("")}</select></div>
      ${member?`<div class="field"><label>Tukar Poin (kelipatan 25.000, 1 poin=Rp1)</label><input id="redeem-points" type="number" min="0" step="25000" value="${ui.redeemPoints}">
      <span class="small muted">Saldo ${member.points.toLocaleString("id-ID")} poin. Transaksi tukar poin tidak mendapat poin baru.</span></div>`:""}
      <div class="summary-row"><span>Total belanja</span><strong>${money(total)}</strong></div>
      <div class="summary-row"><span>Poin ditukar</span><strong>-${money(ui.redeemPoints)}</strong></div>
      <div class="summary-row total"><span>Harus dibayar</span><span>${money(payable)}</span></div>
      <div class="segmented">${["Tunai","Non-Tunai","Split"].map(x=>`<button data-action="pay-type" data-type="${x}" class="${ui.payType===x?"active":""}">${x==="Split"?"Split Payment":x}</button>`).join("")}</div>
      ${paymentFields(payable)}
      <button class="btn success block" data-action="checkout">Bayar</button>
      <button class="btn ghost block" data-action="clear-cart">Kosongkan Keranjang</button>
    </div></section></div>`;
}
function paymentFields(payable){
  if(ui.payType==="Tunai"){
    const change=Math.max(0,ui.received-payable);
    return `<div class="field"><label>Uang Diterima</label><input id="received" type="number" min="0" value="${ui.received}"></div>
    <div class="pay-grid">${["Uang Pas",5000,10000,20000,50000,100000].map(v=>`<button data-action="cash-quick" data-value="${v}">${v==="Uang Pas"?"Uang Pas":Number(v).toLocaleString("id-ID")}</button>`).join("")}</div>
    <p class="small muted">Tombol nominal ditambahkan ke uang diterima, bukan mengganti.</p>
    <div class="summary-row"><span>Kembalian</span><strong>${money(change)}</strong></div>`;
  }
  if(ui.payType==="Non-Tunai") return `<div class="field"><label>Metode Non-Tunai</label><select id="pay-method">${NON_CASH.map(m=>`<option ${m===ui.payMethod?"selected":""}>${m}</option>`).join("")}</select></div>
    <div class="success-box">Nominal non-tunai: <strong>${money(payable)}</strong></div>`;
  const rest=Math.max(0,payable-ui.splitCash);
  return `<div class="notice">Split payment: masukkan nominal tunai terlebih dahulu, sisanya non-tunai. <strong>Tidak ada kembalian.</strong></div>
  <div class="field"><label>1. Nominal Tunai</label><input id="split-cash" type="number" min="0" max="${payable}" value="${ui.splitCash}"></div>
  <div class="field"><label>2. Sisa Non-Tunai (${money(rest)})</label><select id="split-method">${NON_CASH.map(m=>`<option ${m===ui.splitMethod?"selected":""}>${m}</option>`).join("")}</select></div>`;
}
function randomTxCode(){
  const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let code="";
  do{ code=Array.from({length:6},()=>chars[Math.floor(Math.random()*chars.length)]).join(""); }
  while(state.transactions.some(t=>t.code===code));
  return code;
}
function checkout(){
  const shift=activeShift(); if(!shift)return toast("Buka shift terlebih dahulu.");
  if(!cart().length)return toast("Keranjang masih kosong.");
  const employee=outletEmployees().find(e=>e.id===ui.employeeId&&e.status==="Masuk");
  if(!employee)return toast("Pilih nama karyawan berstatus Masuk.");
  const member=state.members.find(m=>m.id===ui.memberId);
  const total=cartTotal(), discount=cartDiscount();
  let redeem=num(ui.redeemPoints);
  if(redeem>0){
    if(!member)return toast("Pilih member untuk menukar poin.");
    if(redeem%25000!==0)return toast("Penukaran poin hanya kelipatan 25.000 poin.");
    if(redeem>member.points)return toast("Saldo poin tidak mencukupi.");
    if(redeem>total)return toast("Poin ditukar tidak boleh melebihi total belanja.");
  }
  const payable=total-redeem;
  let payment={type:ui.payType,cash:0,nonCash:0,nonCashMethod:"",received:0,change:0};
  if(ui.payType==="Tunai"){
    if(ui.received<payable)return toast("Uang diterima kurang dari total pembayaran.");
    payment={...payment,cash:payable,received:ui.received,change:ui.received-payable};
  }else if(ui.payType==="Non-Tunai"){
    payment={...payment,nonCash:payable,nonCashMethod:NON_CASH.includes(ui.payMethod)?ui.payMethod:"EDC-BRI",received:payable};
  }else{
    if(ui.splitCash<0||ui.splitCash>payable)return toast("Nominal tunai split tidak boleh melebihi sisa pembayaran. Tidak ada kembalian.");
    payment={...payment,cash:ui.splitCash,nonCash:payable-ui.splitCash,nonCashMethod:ui.splitMethod,received:payable,change:0};
  }
  const items=cart().map(i=>({...i}));
  items.forEach(i=>{const p=outletProducts().find(x=>x.id===i.productId); if(p)p.stock-=i.qty;});
  let pointsEarned=0;
  if(member){
    if(redeem>0) member.points-=redeem;
    else if(discount<=0){ pointsEarned=Math.floor(total*(TIER_RATE[member.tier]||0)); member.points+=pointsEarned; }
  }
  const tx={id:uid("trx"),code:randomTxCode(),createdAt:new Date().toISOString(),branchId:state.session.branchId,outletId:state.session.outletId,
    shiftId:shift.id,employeeId:employee.id,employeeName:employee.name,memberId:member?.id||"",memberName:member?.name||"Umum",
    items,subtotal:cartSubtotal(),discount,total,pointsRedeemed:redeem,pointsEarned,payment,status:"Berhasil"};
  state.transactions.push(tx); state.carts[state.session.outletId]=[];
  ui.employeeId=""; ui.memberId=""; ui.discountValue=0; ui.received=0; ui.splitCash=0; ui.redeemPoints=0; ui.lastReceiptId=tx.id;
  save(); render();
  setRobo(pointsEarned||redeem?`Transaksi ${tx.code} berhasil. Poin member ${redeem?"ditukar":"bertambah"}.`:`Transaksi ${tx.code} berhasil. Terima kasih!`,pointsEarned||redeem?"celebrate":"wave");
  showReceiptChoice(tx);
}
function receiptHtml(tx){
  const outlet=state.outlets.find(o=>o.id===tx.outletId), branch=state.branches.find(b=>b.id===tx.branchId);
  const payLines=[];
  if(tx.pointsRedeemed)payLines.push(`<div class="row"><span>Poin ditukar</span><span>-${money(tx.pointsRedeemed)}</span></div>`);
  if(tx.payment.cash)payLines.push(`<div class="row"><span>Tunai</span><span>${money(tx.payment.cash)}</span></div>`);
  if(tx.payment.nonCash)payLines.push(`<div class="row"><span>${esc(tx.payment.nonCashMethod)}</span><span>${money(tx.payment.nonCash)}</span></div>`);
  if(tx.payment.received&&tx.payment.type==="Tunai")payLines.push(`<div class="row"><span>Diterima</span><span>${money(tx.payment.received)}</span></div><div class="row"><span>Kembalian</span><span>${money(tx.payment.change)}</span></div>`);
  return `<div class="receipt"><h2>${esc(outlet?.name||"POS Retail")}</h2><div class="center">${esc(branch?.name||"")}<br>${esc(outlet?.address||"")}<br>${esc(outlet?.phone||"")}</div><hr>
  <div class="row"><span>Kode</span><strong>${tx.code}</strong></div><div class="row"><span>Tanggal</span><span>${fmtDate(tx.createdAt)}</span></div>
  <div class="row"><span>Karyawan</span><span>${esc(tx.employeeName)}</span></div><div class="row"><span>Member</span><span>${esc(tx.memberName)}</span></div>
  <div class="row"><span>Status</span><span>${tx.status}</span></div><hr>
  ${tx.items.map(i=>`<div>${esc(i.name)}</div><div class="row"><span>${i.qty} × ${money(i.price)}</span><span>${money(i.qty*i.price)}</span></div>`).join("")}<hr>
  <div class="row"><span>Subtotal</span><span>${money(tx.subtotal)}</span></div>
  ${tx.discount?`<div class="row"><span>Diskon</span><span>-${money(tx.discount)}</span></div>`:""}
  <div class="row"><strong>Total</strong><strong>${money(tx.total)}</strong></div>${payLines.join("")}
  ${tx.pointsEarned?`<div class="row"><span>Poin diperoleh</span><span>${tx.pointsEarned.toLocaleString("id-ID")}</span></div>`:""}
  <hr><div class="center">Terima kasih sudah berbelanja.</div></div>`;
}
function openModal(html,wide=false){ $("#modal-root").innerHTML=`<div class="modal-backdrop" data-action="modal-backdrop"><section class="modal ${wide?"wide":""}" role="dialog" aria-modal="true">${html}</section></div>`; }
function closeModal(){ $("#modal-root").innerHTML=""; }
function modalHead(title,sub=""){return `<div class="modal-head"><div><h2>${title}</h2>${sub?`<p class="muted">${sub}</p>`:""}</div><button class="icon-btn" data-action="close-modal">×</button></div>`;}
function showReceiptChoice(tx){
  openModal(`${modalHead("Pembayaran Berhasil",`Kode transaksi ${tx.code} · ${money(tx.total)}`)}
  ${receiptHtml(tx)}<div class="grid grid2 mt"><button class="btn secondary" data-action="digital-receipt" data-id="${tx.id}">Kirim Digital</button>
  <button class="btn" data-action="print-receipt" data-id="${tx.id}">Cetak Struk 80 mm</button></div>`);
}
function printHtml(html){ $("#print-area").innerHTML=html; window.print(); }
function historyView(){
  const shift=activeShift();
  const rows=outletTransactions().slice().reverse();
  return `<section class="card"><div class="toolbar"><div><h2>Riwayat Transaksi</h2><p class="muted">Transaksi berhasil masuk riwayat. Void hanya shift dan hari yang sama.</p></div></div>
  ${rows.length?`<div class="table-wrap"><table><thead><tr><th>Kode</th><th>Waktu</th><th>Karyawan</th><th>Member</th><th class="num">Total</th><th>Pembayaran</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
  ${rows.map(t=>{const canVoid=t.status==="Berhasil"&&shift&&t.shiftId===shift.id&&sameDay(t.createdAt);return `<tr><td><strong>${t.code}</strong></td><td>${fmtDate(t.createdAt)}</td><td>${esc(t.employeeName)}</td><td>${esc(t.memberName)}</td><td class="num">${money(t.total)}</td>
  <td>${esc(t.payment.type)}${t.payment.nonCashMethod?` · ${esc(t.payment.nonCashMethod)}`:""}</td><td><span class="pill ${t.status==="Void"?"bad":"ok"}">${t.status}</span></td>
  <td><div class="actions"><button class="btn ghost smallbtn" data-action="view-receipt" data-id="${t.id}">Struk</button>
  <button class="btn danger smallbtn" data-action="void-tx" data-id="${t.id}" ${canVoid?"":"disabled"}>Void</button></div></td></tr>`;}).join("")}
  </tbody></table></div>`:'<div class="empty">Belum ada transaksi.</div>'}</section>`;
}
function voidTransaction(id,reason=""){
  const tx=state.transactions.find(t=>t.id===id), shift=activeShift();
  if(!tx||tx.status!=="Berhasil"||!shift||tx.shiftId!==shift.id||!sameDay(tx.createdAt))return toast("Void hanya pada shift dan hari yang sama.");
  if(!reason){
    openModal(`${modalHead("Void Transaksi",`Kode ${tx.code} · ${esc(tx.employeeName)} · ${money(tx.total)}`)}
    <form id="void-form" class="grid"><input type="hidden" name="txId" value="${tx.id}">
    <div class="field"><label>Alasan Void</label><input name="reason" required placeholder="Contoh: Simulasi void"></div>
    <p class="muted">Stok dan poin transaksi ini akan dikembalikan.</p>
    <div class="actions"><button type="button" class="btn secondary" data-action="close-modal">Batal</button><button class="btn danger">Void Transaksi</button></div></form>`);
    setTimeout(()=>document.querySelector('#void-form input[name="reason"]')?.focus(),50);
    return;
  }
  tx.items.forEach(i=>{const p=outletProducts(tx.outletId).find(x=>x.id===i.productId); if(p)p.stock+=i.qty;});
  const member=state.members.find(m=>m.id===tx.memberId);
  if(member){ member.points=Math.max(0,member.points-(tx.pointsEarned||0)+(tx.pointsRedeemed||0)); }
  tx.status="Void"; tx.voidAt=new Date().toISOString(); tx.voidReason=reason; closeModal(); save(); render(); setRobo(`Transaksi ${tx.code} sudah di-Void.`,"sad"); toast("Transaksi berhasil di-Void.");
}
function expenseFormHtml(){
  const draft=ui.expenseDraft||{};
  const employees=outletEmployees().filter(e=>e.status==="Masuk");
  const selectedCategory=draft.category||state.expenseCategories[0]||"Biaya Lain-lain";
  return `<form id="expense-form" class="grid">
    <div class="field"><label>Nama Karyawan</label><select name="employeeId" required>
      <option value="">Pilih karyawan Masuk</option>
      ${employees.map(e=>`<option value="${e.id}" ${draft.employeeId===e.id?"selected":""}>${esc(e.name)} — Masuk</option>`).join("")}
    </select>${employees.length?"":'<small class="muted">Belum ada karyawan berstatus Masuk. Lakukan Absensi Masuk terlebih dahulu.</small>'}</div>
    <div class="field"><label>Kategori Biaya</label><div class="actions"><select name="category" style="flex:1">${state.expenseCategories.map(c=>`<option ${c===selectedCategory?"selected":""}>${esc(c)}</option>`).join("")}</select>
      <button type="button" class="btn secondary" data-action="expense-category-guide">Lihat Kategori</button></div></div>
    <div class="field"><label>Tambah Kategori Biaya Baru (opsional, berlaku semua outlet)</label><input name="newCategory" value="${esc(draft.newCategory||"")}" placeholder="Nama kategori baru"></div>
    <div class="field"><label>Nominal Pembayaran</label><input name="amount" type="number" min="1" required value="${esc(draft.amount||"")}" placeholder="Contoh: 20000"></div>
    <div class="field"><label>Biaya / Keterangan</label><textarea name="note" rows="3" placeholder="Keterangan pengeluaran">${esc(draft.note||"")}</textarea></div>
    <div class="field"><label>Lampiran</label><input name="attachment" type="file" accept="image/*,.pdf"></div>
    <button class="btn">Simpan Pengeluaran</button></form>`;
}
function captureExpenseDraft(){
  const form=$("#expense-form"); if(!form)return;
  const data=new FormData(form);
  ui.expenseDraft={employeeId:String(data.get("employeeId")||""),category:String(data.get("category")||""),newCategory:String(data.get("newCategory")||""),amount:String(data.get("amount")||""),note:String(data.get("note")||"")};
  ui.expenseReturnModal=Boolean(form.closest(".modal"));
}
function returnToExpenseForm(){
  if(ui.expenseReturnModal)openModal(`${modalHead("Pengeluaran Kasir","Nama Karyawan · Kategori Biaya · Nominal Pembayaran · Biaya · Lampiran")}${expenseFormHtml()}`);
  else{closeModal();render();}
}
function expenseCategoryGuideHtml(){
  return `${modalHead("Kategori Biaya","Klik Pilih untuk memakai kategori pada pengeluaran.")}
  <div class="table-wrap"><table><thead><tr><th>No.</th><th>Kategori</th><th>Contoh Pengeluaran</th><th>Aksi</th></tr></thead><tbody>
  ${EXPENSE_CATEGORY_GUIDE.map((x,i)=>`<tr><td>${i+1}</td><td><strong>${esc(x[0])}</strong></td><td>${esc(x[1])}</td>
  <td><button type="button" class="btn smallbtn" data-action="expense-category-pick" data-category="${esc(x[0])}">Pilih</button></td></tr>`).join("")}
  </tbody></table></div>
  <button type="button" class="btn secondary block mt" data-action="expense-category-back">Kembali ke Form Pengeluaran</button>`;
}
function expenseView(){
  const rows=state.expenses.filter(e=>e.outletId===state.session.outletId).slice().reverse();
  return `<div class="grid grid2"><section class="card"><h2>Catat Pengeluaran</h2><p class="muted">Kolom mengikuti Accurate POS Indonesia. Pengeluaran tunai mengurangi Saldo Tunai.</p>${expenseFormHtml()}</section>
  <section class="card"><h2>Pengeluaran Outlet</h2>${rows.length?`<div class="table-wrap"><table><thead><tr><th>Waktu</th><th>Karyawan</th><th>Kategori Biaya</th><th class="num">Nominal</th><th>Biaya</th><th>Lampiran</th><th>Aksi</th></tr></thead><tbody>
  ${rows.map(e=>`<tr><td>${fmtDate(e.createdAt)}</td><td>${esc(e.employeeName||e.inputBy||"-")}</td><td>${esc(e.category)}</td><td class="num">${money(e.amount)}</td><td>${esc(e.note||"-")}</td><td>${esc(e.attachmentName||"-")}</td>
  <td><button class="btn danger smallbtn" data-action="delete-expense" data-id="${e.id}">Hapus</button></td></tr>`).join("")}</tbody></table></div>`:'<div class="empty">Belum ada pengeluaran.</div>'}</section></div>`;
}
function saveExpense(form){
  const data=new FormData(form); let category=String(data.get("category")||"Lainnya");
  const newCategory=String(data.get("newCategory")||"").trim();
  if(newCategory){
    const existing=state.expenseCategories.find(c=>c.toLowerCase()===newCategory.toLowerCase());
    category=existing||newCategory; if(!existing)state.expenseCategories.push(newCategory);
  }
  const amount=num(data.get("amount")); if(amount<=0)return toast("Nominal Pembayaran harus lebih dari nol.");
  const employee=outletEmployees().find(e=>e.id===String(data.get("employeeId"))&&e.status==="Masuk");
  if(!employee)return toast("Pilih nama karyawan yang berstatus Masuk.");
  const file=form.querySelector('input[name="attachment"]')?.files?.[0];
  const expense={id:uid("pengeluaran"),createdAt:new Date().toISOString(),branchId:state.session.branchId,outletId:state.session.outletId,
    shiftId:activeShift()?.id||"",category,amount,note:String(data.get("note")||""),attachmentName:file?.name||"",method:"Tunai",employeeId:employee.id,employeeName:employee.name,inputBy:employee.name};
  state.expenses.push(expense); ui.expenseDraft={}; save(); closeModal(); render(); setRobo("Pengeluaran tercatat dan Saldo Tunai berkurang.","wave"); toast("Pengeluaran tersimpan.");
}

function productView(){
  const tabs=[["master","Master Nama Barang"],["bulk","Edit Massal"],["price","Edit Harga Jual Massal"],["import","Import Produk"],["category","Kategori"]];
  let body="";
  if(ui.productTab==="master") body=productMasterHtml();
  else if(ui.productTab==="bulk") body=productBulkHtml();
  else if(ui.productTab==="price") body=productPriceHtml();
  else if(ui.productTab==="import") body=productImportHtml();
  else body=categoryHtml();
  return `<section class="card"><div class="toolbar"><div><h2>Produk — ${esc(currentOutlet()?.name)}</h2><p class="muted">Master Produk terpisah per outlet. Kategori sama untuk semua outlet. Tidak ada scan kode.</p></div></div>
  <div class="quick mb">${tabs.map(t=>`<button data-action="product-tab" data-tab="${t[0]}" style="${ui.productTab===t[0]?"background:var(--brand);color:#fff":""}">${t[1]}</button>`).join("")}</div>${body}</section>`;
}
function productMasterHtml(){
  const editing=outletProducts().find(p=>p.id===ui.editingProductId);
  return `<form id="product-form" class="grid grid4 mb">
    <div class="field"><label>Nama Barang</label><input name="name" required value="${esc(editing?.name||"")}"></div>
    <div class="field"><label>Kode Produk (wajib, boleh sama)</label><input name="code" required value="${esc(editing?.code||"")}"></div>
    <div class="field"><label>Harga Modal</label><input name="cost" type="number" min="0" required value="${editing?.cost??""}"></div>
    <div class="field"><label>Harga Jual (boleh 0)</label><input name="price" type="number" min="0" required value="${editing?.price??""}"></div>
    <div class="field"><label>Stok (boleh minus)</label><input name="stock" type="number" step="1" required value="${editing?.stock??0}"></div>
    <div class="field"><label>Kategori</label><select name="category">${state.categories.map(c=>`<option ${c===editing?.category?"selected":""}>${esc(c)}</option>`).join("")}</select></div>
    <div class="field"><label>Status</label><select name="status"><option ${editing?.status==="Aktif"?"selected":""}>Aktif</option><option ${editing?.status==="Nonaktif"?"selected":""}>Nonaktif</option></select></div>
    <div class="field"><label>&nbsp;</label><div class="actions"><button class="btn">${editing?"Simpan Edit":"Tambah Produk"}</button>${editing?'<button type="button" class="btn ghost" data-action="cancel-product-edit">Batal</button>':""}</div></div>
  </form>
  <div class="table-wrap"><table><thead><tr><th>No</th><th>Nama Barang</th><th>Kode Produk</th><th class="num">Harga Modal</th><th class="num">Harga Jual</th><th class="num">Stok</th><th>Kategori</th><th>Status</th><th>Edit</th><th>Hapus</th></tr></thead><tbody>
  ${outletProducts().map((p,i)=>`<tr><td>${i+1}</td><td><strong>${esc(p.name)}</strong></td><td>${esc(p.code)}</td><td class="num">${money(p.cost)}</td><td class="num">${money(p.price)}</td><td class="num">${p.stock}</td><td>${esc(p.category)}</td><td><span class="pill ${p.status==="Aktif"?"ok":"warn"}">${p.status}</span></td>
  <td><button class="btn secondary smallbtn" data-action="edit-product" data-id="${p.id}">Edit</button></td>
  <td><button class="btn danger smallbtn" data-action="delete-product" data-id="${p.id}">Hapus</button></td></tr>`).join("")}
  </tbody></table></div>`;
}
function productBulkHtml(){
  return `<p class="muted">Semua produk langsung tampil. Edit Stok, Kode Produk, Harga Modal, Harga Jual, Kategori, dan Status manual satu per satu, lalu Simpan.</p>
  <form id="bulk-form"><div class="table-wrap"><table><thead><tr><th>Nama Barang</th><th>Kode Produk</th><th>Harga Modal</th><th>Harga Jual</th><th>Stok</th><th>Kategori</th><th>Status</th></tr></thead><tbody>
  ${outletProducts().map(p=>`<tr data-id="${p.id}"><td><strong>${esc(p.name)}</strong></td>
  <td><input class="table-input" name="code" required value="${esc(p.code)}"></td>
  <td><input class="table-input" name="cost" type="number" min="0" value="${p.cost}"></td>
  <td><input class="table-input" name="price" type="number" min="0" value="${p.price}"></td>
  <td><input class="table-input" name="stock" type="number" step="1" value="${p.stock}"></td>
  <td><select class="table-input wide" name="category">${state.categories.map(c=>`<option ${c===p.category?"selected":""}>${esc(c)}</option>`).join("")}</select></td>
  <td><select class="table-input" name="status"><option ${p.status==="Aktif"?"selected":""}>Aktif</option><option ${p.status==="Nonaktif"?"selected":""}>Nonaktif</option></select></td></tr>`).join("")}
  </tbody></table></div><button class="btn mt">Simpan Edit Massal</button></form>`;
}
function productPriceHtml(){
  const codes=[...new Set(outletProducts().map(p=>p.code))];
  return `<div class="grid grid2"><form id="price-code-form" class="card"><h3>Berdasarkan Kode Produk</h3>
    <div class="field"><label>Kode Produk</label><select name="code">${codes.map(c=>`<option>${esc(c)}</option>`).join("")}</select></div>
    <div class="field mt"><label>Kenaikan dari Harga Modal (%)</label><input name="percent" type="number" step="0.01" required value="30"></div>
    <button class="btn mt">Terapkan + Pembulatan</button></form>
  <form id="price-code-category-form" class="card"><h3>Berdasarkan Kode Produk + Kategori</h3>
    <div class="field"><label>Kode Produk</label><select name="code">${codes.map(c=>`<option>${esc(c)}</option>`).join("")}</select></div>
    <div class="field mt"><label>Kategori</label><select name="category">${state.categories.map(c=>`<option>${esc(c)}</option>`).join("")}</select></div>
    <div class="field mt"><label>Kenaikan dari Harga Modal (%)</label><input name="percent" type="number" step="0.01" required value="30"></div>
    <button class="btn mt">Terapkan + Pembulatan</button></form></div>
  <div class="notice mt">Pembulatan: 500–1.999→2.000; 2.001–2.499→2.500; 2.501–2.999→3.000; 3.001–3.299→3.300; 3.301–3.499→3.500; 3.501–3.999→4.000; 4.001–4.999→5.000; 5.001–7.999→8.000; 8.001–10.000→15.000. Di luar rentang, desimal dibulatkan ke rupiah terdekat.</div>`;
}
function productImportHtml(){
  return `<div class="notice">Import mengganti Master Nama Barang outlet ini mengikuti file. Jika nama sama, semua kolom mengikuti import termasuk stok. Produk yang tidak ada di file akan hilang dari master outlet ini. Satu baris error membatalkan seluruh import.</div>
  <p>Format CSV dengan header:</p><p><span class="kbd">Nama Barang,Kode Produk,Harga Modal,Harga Jual,Stok,Kategori,Status</span></p>
  <form id="import-form" class="grid"><div class="field"><label>File CSV</label><input name="file" type="file" accept=".csv,text/csv" required></div>
  <button class="btn">Import & Ganti Master Outlet Ini</button></form>
  <button class="btn ghost mt" data-action="download-template">Unduh Template CSV</button>`;
}
function categoryHtml(){
  return `<form id="category-form" class="grid grid2 mb"><div class="field"><label>Nama Kategori Baru</label><input name="name" required></div>
  <div class="field"><label>&nbsp;</label><button class="btn">Tambah Kategori</button></div></form>
  <div class="table-wrap"><table><thead><tr><th>No</th><th>Nama Kategori</th><th>Jumlah Produk Semua Outlet</th><th>Hapus</th></tr></thead><tbody>
  ${state.categories.map((c,i)=>{const count=Object.values(state.products).flat().filter(p=>p.category===c).length;return `<tr><td>${i+1}</td><td>${esc(c)}</td><td>${count}</td>
  <td>${c==="Tanpa Kategori"?'<span class="muted">Bawaan sistem</span>':`<button class="btn danger smallbtn" data-action="delete-category" data-name="${esc(c)}">Hapus</button>`}</td></tr>`;}).join("")}
  </tbody></table></div><p class="muted">Jika kategori yang masih dipakai dihapus, produknya dipindahkan ke Tanpa Kategori.</p>`;
}
function memberView(){
  const editing=state.members.find(m=>m.id===ui.editingMemberId);
  return `<section class="card"><h2>Master Anggota</h2><p class="muted">Kode Member manual dan wajib unik. Member khusus poin. Poin reset setiap 1 Januari.</p>
  <form id="member-form" class="grid grid4 mb">
    <div class="field"><label>Kode Member</label><input name="code" required value="${esc(editing?.code||"")}"></div>
    <div class="field"><label>Nama</label><input name="name" required value="${esc(editing?.name||"")}"></div>
    <div class="field"><label>No. HP / WhatsApp</label><input name="phone" value="${esc(editing?.phone||"")}"></div>
    <div class="field"><label>Pilihan</label><select name="tier">${Object.keys(TIER_RATE).map(t=>`<option ${t===editing?.tier?"selected":""}>${t}</option>`).join("")}</select></div>
    <div class="field"><label>Poin</label><input name="points" type="number" min="0" value="${editing?.points??0}"></div>
    <div class="field"><label>Status</label><select name="status"><option ${editing?.status==="Aktif"?"selected":""}>Aktif</option><option ${editing?.status==="Nonaktif"?"selected":""}>Nonaktif</option></select></div>
    <div class="field"><label>&nbsp;</label><div class="actions"><button class="btn">${editing?"Simpan Edit":"Tambah Member"}</button>${editing?'<button type="button" class="btn ghost" data-action="cancel-member-edit">Batal</button>':""}</div></div>
  </form>
  <div class="table-wrap"><table><thead><tr><th>No</th><th>Kode Member</th><th>Nama</th><th>No. HP</th><th>Pilihan</th><th class="num">Poin</th><th>Status</th><th>Edit</th><th>Hapus</th></tr></thead><tbody>
  ${state.members.map((m,i)=>`<tr><td>${i+1}</td><td>${esc(m.code)}</td><td>${esc(m.name)}</td><td>${esc(m.phone)}</td><td>${m.tier} ${TIER_RATE[m.tier]*100}%</td><td class="num">${m.points.toLocaleString("id-ID")}</td><td>${m.status}</td>
  <td><button class="btn secondary smallbtn" data-action="edit-member" data-id="${m.id}">Edit</button></td>
  <td><button class="btn danger smallbtn" data-action="delete-member" data-id="${m.id}">Hapus</button></td></tr>`).join("")}
  </tbody></table></div></section>`;
}
function employeeView(){
  const editing=state.employees.find(e=>e.id===ui.editingEmployeeId);
  return `<section class="card"><h2>${state.mode==="kasir"?"Absensi Karyawan":"Karyawan & Absensi"}</h2>
  <p class="muted">Karyawan yang belum absensi berstatus Libur. Setelah Absensi Masuk dengan PIN, status otomatis Masuk dan jam masuk muncul di laporan.</p>
  ${state.mode==="admin"?`<form id="employee-form" class="grid grid4 mb">
    <div class="field"><label>Shift 1 (jam shift)</label><input name="shift1" required value="${esc(editing?.shift1||"07.00–15.00")}"></div>
    <div class="field"><label>Nama Karyawan</label><input name="name" required value="${esc(editing?.name||"")}"></div>
    <div class="field"><label>PIN</label><input name="pin" required inputmode="numeric" value="${esc(editing?.pin||"")}"></div>
    <div class="field"><label>&nbsp;</label><div class="actions"><button class="btn">${editing?"Simpan Edit":"Tambah Karyawan"}</button>${editing?'<button type="button" class="btn ghost" data-action="cancel-employee-edit">Batal</button>':""}</div></div>
  </form>`:""}
  <div class="table-wrap"><table><thead><tr><th>Shift 1</th><th>Nama Karyawan</th><th>Cabang</th><th>Outlet</th><th>PIN</th><th>Status</th><th>Jam Masuk</th><th>Aksi</th></tr></thead><tbody>
  ${outletEmployees().map(e=>`<tr><td>${esc(e.shift1)}</td><td><strong>${esc(e.name)}</strong></td><td>${esc(currentBranch()?.name)}</td><td>${esc(currentOutlet()?.name)}</td><td>${state.mode==="admin"?"••••":esc(e.pin)}</td>
  <td><span class="pill ${e.status==="Masuk"?"ok":"warn"}">${e.status}</span></td><td>${e.lastIn?fmtDate(e.lastIn):"-"}</td>
  <td><div class="actions">${e.status==="Libur"?`<button class="btn success smallbtn" data-action="attendance-in" data-id="${e.id}">Absensi Masuk</button>`:`<button class="btn warn smallbtn" data-action="attendance-out" data-id="${e.id}">Absensi Pulang</button>`}
  ${state.mode==="admin"?`<button class="btn secondary smallbtn" data-action="edit-employee" data-id="${e.id}">Edit</button><button class="btn danger smallbtn" data-action="delete-employee" data-id="${e.id}">Hapus</button>`:""}</div></td></tr>`).join("")}
  </tbody></table></div>
  <h3 class="mt">Riwayat Absensi Outlet</h3>${state.attendance.filter(a=>a.outletId===state.session.outletId).slice().reverse().slice(0,10).map(a=>`<p>• ${fmtDate(a.time)} — ${esc(a.employeeName)} — ${a.type}</p>`).join("")||'<div class="empty">Belum ada absensi.</div>'}
  </section>`;
}
function branchView(){
  return `<section class="card"><div class="toolbar"><div><h2>Cabang & Outlet</h2><p class="muted">Data dibuat saat pengaturan awal. Tambah cabang/outlet lewat pengaturan awal lagi.</p></div>
  <button class="btn secondary" data-action="setup-again">Buka Pengaturan Awal Lagi</button></div>
  <div class="table-wrap"><table><thead><tr><th>Cabang</th><th>Outlet</th><th>Kepala Outlet</th><th>Alamat</th><th>Telepon</th><th>Status Sesi</th></tr></thead><tbody>
  ${state.outlets.map(o=>`<tr><td>${esc(state.branches.find(b=>b.id===o.branchId)?.name)}</td><td>${esc(o.name)}</td><td>${esc(o.head)}</td><td>${esc(o.address||"-")}</td><td>${esc(o.phone||"-")}</td>
  <td>${o.id===state.session.outletId?'<span class="pill ok">Outlet aktif</span>':'<span class="pill">Terkunci</span>'}</td></tr>`).join("")}
  </tbody></table></div></section>`;
}
function filteredTransactions(){
  return outletTransactions().filter(t=>{
    const d=new Date(t.createdAt);
    if(ui.reportFrom && d<new Date(ui.reportFrom+"T00:00:00"))return false;
    if(ui.reportTo && d>new Date(ui.reportTo+"T23:59:59"))return false;
    if(ui.reportMethod!=="Semua" && t.payment.type!==ui.reportMethod && t.payment.nonCashMethod!==ui.reportMethod)return false;
    if(ui.reportStatus!=="Semua" && t.status!==ui.reportStatus)return false;
    return true;
  });
}
function reportView(){
  const tabs=["Penjualan","Pembayaran","Barang & Laba","Member & Poin","Void"];
  const txs=filteredTransactions(), ok=txs.filter(t=>t.status==="Berhasil");
  let body="";
  if(ui.reportTab==="Penjualan"){
    body=`<div class="grid grid3">${stat("Penjualan Bersih",money(ok.reduce((s,t)=>s+t.total,0)))}${stat("Jumlah Transaksi",ok.length)}${stat("Rata-rata Transaksi",money(ok.length?ok.reduce((s,t)=>s+t.total,0)/ok.length:0))}</div>
    ${txTable(txs)}`;
  }else if(ui.reportTab==="Pembayaran"){
    const methods=["Tunai",...NON_CASH,"Poin"];
    body=`<div class="table-wrap"><table><thead><tr><th>Metode</th><th class="num">Nominal Berhasil</th></tr></thead><tbody>${methods.map(m=>{
      const v=m==="Tunai"?ok.reduce((s,t)=>s+t.payment.cash,0):m==="Poin"?ok.reduce((s,t)=>s+t.pointsRedeemed,0):ok.reduce((s,t)=>s+(t.payment.nonCashMethod===m?t.payment.nonCash:0),0);
      return `<tr><td>${m}</td><td class="num">${money(v)}</td></tr>`;}).join("")}</tbody></table></div>`;
  }else if(ui.reportTab==="Barang & Laba"){
    const map={}; ok.forEach(t=>t.items.forEach(i=>{map[i.name]=map[i.name]||{qty:0,omzet:0,modal:0};map[i.name].qty+=i.qty;map[i.name].omzet+=i.qty*i.price;map[i.name].modal+=i.qty*i.cost;}));
    body=`<div class="table-wrap"><table><thead><tr><th>Nama Barang</th><th class="num">QTY Terjual</th><th class="num">Omzet</th><th class="num">Modal</th><th class="num">Laba Kotor</th></tr></thead><tbody>
    ${Object.entries(map).sort((a,b)=>b[1].qty-a[1].qty).map(([name,v])=>`<tr><td>${esc(name)}</td><td class="num">${v.qty}</td><td class="num">${money(v.omzet)}</td><td class="num">${money(v.modal)}</td><td class="num">${money(v.omzet-v.modal)}</td></tr>`).join("")||'<tr><td colspan="5">Belum ada penjualan.</td></tr>'}
    </tbody></table></div>`;
  }else if(ui.reportTab==="Member & Poin"){
    body=`<div class="table-wrap"><table><thead><tr><th>Kode Member</th><th>Nama</th><th>Pilihan</th><th class="num">Saldo Poin</th><th class="num">Nilai Poin</th></tr></thead><tbody>
    ${state.members.map(m=>`<tr><td>${esc(m.code)}</td><td>${esc(m.name)}</td><td>${m.tier}</td><td class="num">${m.points.toLocaleString("id-ID")}</td><td class="num">${money(m.points)}</td></tr>`).join("")}
    </tbody></table></div><p class="muted">Poin diterbitkan pada transaksi terfilter: ${ok.reduce((s,t)=>s+t.pointsEarned,0).toLocaleString("id-ID")} · ditukar: ${ok.reduce((s,t)=>s+t.pointsRedeemed,0).toLocaleString("id-ID")}.</p>`;
  }else{
    const voids=txs.filter(t=>t.status==="Void");
    body=`<div class="grid grid2">${stat("Jumlah Void",voids.length)}${stat("Nilai Void",money(voids.reduce((s,t)=>s+t.total,0)))}</div>${txTable(voids)}`;
  }
  return `<section class="card"><h2>Laporan ${esc(currentOutlet()?.name)}</h2>
  <div class="quick mb">${tabs.map(t=>`<button data-action="report-tab" data-tab="${t}" style="${ui.reportTab===t?"background:var(--brand);color:#fff":""}">${t}</button>`).join("")}</div>
  <div class="toolbar"><div class="field"><label>Dari Tanggal</label><input id="report-from" type="date" value="${ui.reportFrom}"></div>
  <div class="field"><label>Sampai Tanggal</label><input id="report-to" type="date" value="${ui.reportTo}"></div>
  <div class="field"><label>Metode Pembayaran</label><select id="report-method">${["Semua","Tunai","Non-Tunai","Split",...NON_CASH].map(m=>`<option ${m===ui.reportMethod?"selected":""}>${m}</option>`).join("")}</select></div>
  <div class="field"><label>Status</label><select id="report-status">${["Semua","Berhasil","Void"].map(m=>`<option ${m===ui.reportStatus?"selected":""}>${m}</option>`).join("")}</select></div>
  <div class="actions"><button class="btn secondary" data-action="export-report">Ekspor Excel/CSV</button><button class="btn ghost" data-action="print-report">Cetak / PDF</button></div></div>
  <div id="report-body">${body}</div></section>`;
}
function txTable(txs){
  return txs.length?`<div class="table-wrap mt"><table><thead><tr><th>Kode</th><th>Waktu</th><th>Karyawan</th><th>Member</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>
  ${txs.slice().reverse().map(t=>`<tr><td>${t.code}</td><td>${fmtDate(t.createdAt)}</td><td>${esc(t.employeeName)}</td><td>${esc(t.memberName)}</td><td class="num">${money(t.total)}</td><td>${t.status}</td></tr>`).join("")}
  </tbody></table></div>`:'<div class="empty mt">Tidak ada data pada filter ini.</div>';
}
function aiView(){
  const quick=state.mode==="kasir"
    ?["Stok paling banyak?","Stok yang harus diorder?","Saldo tunai sekarang?","Absensi karyawan masuk?"]
    :["Stok paling banyak?","Omset sekarang?","Omset minggu ini?","Omset bulan ini?","Pengeluaran terbaru?","Void apa saja?","Absensi Budi?"];
  return `<section class="card"><h2>Tanya Admin AI ${state.mode==="kasir"?"Terbatas":""}</h2>
  <p class="muted">${state.mode==="kasir"?"Kasir hanya dapat menanyakan data outlet dan shiftnya. Harga Modal, laba, omset semua outlet, dan pengeluaran dibatasi.":"Admin AI menjawab data produk dan transaksi outlet aktif."}</p>
  <div class="quick mb">${quick.map(q=>`<button data-action="ai-quick" data-q="${esc(q)}">${q}</button>`).join("")}</div>
  <div class="chat" id="ai-chat">${state.chat.map(m=>`<div class="bubble ${m.role}">${m.html}</div>`).join("")}</div>
  <form id="ai-form" class="grid mt" style="grid-template-columns:1fr auto"><input class="input" name="question" required placeholder="Contoh: omset bulan lalu? / kode transaksi A7K9P2?" value="${esc(ui.aiDraft)}">
  <button class="btn">Tanya</button></form></section>`;
}
function answerAI(raw){
  const q=raw.toLowerCase().trim();
  const restricted=state.mode==="kasir" && /(modal|laba|pengeluaran|semua outlet|omset)/.test(q);
  if(restricted)return "Maaf, Tanya Admin AI untuk Kasir dibatasi. Data itu tidak dapat ditanyakan dari mode Kasir.";
  const codeMatch=raw.toUpperCase().match(/\b[A-Z0-9]{6}\b/);
  if(codeMatch && (q.includes("kode")||q.includes("transaksi")||q.includes("struk"))){
    const tx=outletTransactions().find(t=>t.code===codeMatch[0]);
    return tx?`Struk <strong>${tx.code}</strong> ditemukan.<br>${fmtDate(tx.createdAt)} · ${esc(tx.employeeName)} · ${esc(tx.memberName)} · <strong>${money(tx.total)}</strong> · ${tx.status}<br>${tx.items.map(i=>`${esc(i.name)} × ${i.qty}`).join(", ")}`:`Kode transaksi ${codeMatch[0]} tidak ditemukan di outlet ini.`;
  }
  if(q.includes("stok paling banyak")||q.includes("stok terbanyak")){
    const rows=outletProducts().slice().sort((a,b)=>b.stock-a.stock).slice(0,10);
    return `<strong>Stok paling banyak</strong><div class="table-wrap mt"><table><thead><tr><th>Nama Barang</th><th>Kode Produk</th><th>Stok</th></tr></thead><tbody>${rows.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.code)}</td><td>${p.stock}</td></tr>`).join("")}</tbody></table></div>`;
  }
  if(q.includes("harus diorder")||q.includes("harus di order")||q.includes("stok menipis")){
    const rows=lowStock(); return rows.length?`<strong>Stok yang Harus Di Order (${rows.length})</strong><br>${rows.map(p=>`${esc(p.name)} (${esc(p.code)}) — stok ${p.stock}`).join("<br>")}`:"Tidak ada produk dengan stok kurang dari 20.";
  }
  if(q.includes("saldo tunai")){const b=balances();return `Saldo Awal <strong>${money(b.opening)}</strong>, Saldo Tunai <strong>${money(b.cash)}</strong>, Saldo Non-Tunai <strong>${money(b.nonCash)}</strong>.`;}
  if(q.includes("omset")){
    const now=new Date(); let start,end=now,label="sekarang (hari ini)";
    if(q.includes("minggu")){
      end=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1,23,59,59);
      start=new Date(end.getFullYear(),end.getMonth(),end.getDate()-6,0,0,0); label="minggu ini (7 hari sampai kemarin)";
    }else if(q.includes("bulan lalu")){
      start=new Date(now.getFullYear(),now.getMonth()-1,1); end=new Date(now.getFullYear(),now.getMonth(),0,23,59,59); label="bulan lalu";
    }else if(q.includes("bulan")){
      const months=["januari","februari","maret","april","mei","juni","juli","agustus","september","oktober","november","desember"];
      const idx=months.findIndex(m=>q.includes(m));
      if(idx>=0){start=new Date(now.getFullYear(),idx,1);end=new Date(now.getFullYear(),idx+1,0,23,59,59);label=`bulan ${months[idx]}`;}
      else{start=new Date(now.getFullYear(),now.getMonth(),1);label="bulan ini";}
    }else start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    return `Omset ${label} di ${esc(currentOutlet()?.name)}: <strong>${money(omzetBetween(start,end))}</strong><br><span class="muted">${fmtDay(start)} sampai ${fmtDay(end)}</span>`;
  }
  if(q.includes("pengeluaran")){
    const rows=state.expenses.filter(e=>e.outletId===state.session.outletId).slice().reverse().slice(0,10);
    return rows.length?`<strong>Pengeluaran terbaru</strong><br>${rows.map(e=>`${fmtDate(e.createdAt)} · ${esc(e.employeeName||e.inputBy||"-")} · ${esc(e.category)} · <strong>${money(e.amount)}</strong> · ${esc(e.note||"-")}`).join("<br>")}`:"Belum ada pengeluaran.";
  }
  if(q.includes("void")){
    const rows=outletTransactions().filter(t=>t.status==="Void").slice().reverse();
    if(!rows.length)return "Belum ada transaksi Void.";
    return `<strong>Daftar Void</strong><div class="table-wrap mt"><table><thead><tr><th>Waktu</th><th>Nama Barang</th><th>Stok</th><th>Nama Karyawan</th><th>Status</th></tr></thead><tbody>
    ${rows.flatMap(t=>t.items.map(i=>{const p=outletProducts().find(x=>x.id===i.productId);return `<tr><td>${fmtDate(t.voidAt||t.createdAt)}</td><td>${esc(i.name)}</td><td>${p?.stock??"-"}</td><td>${esc(t.employeeName)}</td><td>VOID</td></tr>`;})).join("")}
    </tbody></table></div>`;
  }
  if(q.includes("absensi")||q.includes("karyawan")){
    const rows=outletEmployees().filter(e=>q.includes(e.name.toLowerCase())||!outletEmployees().some(x=>q.includes(x.name.toLowerCase())));
    return `<strong>Absensi</strong><div class="table-wrap mt"><table><thead><tr><th>Nama Karyawan</th><th>Cabang</th><th>Outlet</th><th>Status</th><th>Waktu</th></tr></thead><tbody>
    ${rows.map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(currentBranch()?.name)}</td><td>${esc(currentOutlet()?.name)}</td><td>${e.status}</td><td>${e.lastIn?fmtDate(e.lastIn):"-"}</td></tr>`).join("")}
    </tbody></table></div>`;
  }
  if(q.includes("member")||q.includes("poin")){
    return state.members.map(m=>`${esc(m.code)} — ${esc(m.name)} (${m.tier}) — ${m.points.toLocaleString("id-ID")} poin`).join("<br>");
  }
  return "Saya dapat menjawab stok paling banyak, kode transaksi, omset sekarang/minggu ini/bulan, pengeluaran terbaru, Void, absensi, member, dan saldo tunai berdasarkan data outlet aktif.";
}
function animationView(){
  return `<section class="card"><h2>Animasi AI — RoboKasir</h2><p class="muted">Maskot robot kasir tampil tanpa suara. Pesan disampaikan lewat animasi dan gelembung teks singkat. Klik RoboKasir untuk membuka Tanya Admin AI terbatas.</p>
  <div class="actions"><button class="btn" data-action="robo-demo" data-mood="wave" data-text="Briefing hari ini siap!">Briefing</button>
  <button class="btn success" data-action="robo-demo" data-mood="celebrate" data-text="Transaksi berhasil. Poin member bertambah!">Transaksi Berhasil</button>
  <button class="btn warn" data-action="robo-demo" data-mood="wave" data-text="Ada stok yang harus diorder.">Stok Diorder</button>
  <button class="btn danger" data-action="robo-demo" data-mood="sad" data-text="Transaksi di-Void.">Void</button>
  <button class="btn secondary" data-action="toggle-robo">${state.roboHidden?"Tampilkan RoboKasir":"Mode Cepat: Sembunyikan RoboKasir"}</button></div></section>`;
}
function settingsView(){
  return `<section class="card"><h2>Pengaturan</h2><p class="muted">Admin dapat mengakses semuanya kecuali pengaturan Owner. Data prototipe tersimpan di localStorage browser ini.</p>
  <div class="grid grid2 mt"><form id="password-form" class="card"><h3>Ganti Password Kepala Outlet</h3>
  <div class="field"><label>Password Baru</label><input name="password" type="password" minlength="4" required></div><button class="btn mt">Simpan Password</button></form>
  <div class="card"><h3>Data Prototipe</h3><div class="actions"><button class="btn secondary" data-action="export-state">Unduh Cadangan JSON</button>
  <button class="btn ghost" data-action="setup-again">Pengaturan Awal Lagi</button>
  <button class="btn danger" data-action="reset-state">Reset Semua Data</button></div></div></div></section>`;
}
function closeView(){
  const shift=activeShift();
  if(!shift)return `<section class="card"><h2>Tutup Kasir</h2><div class="empty">Tidak ada shift aktif.</div><button class="btn mt" data-action="nav" data-view="kasir">Buka Shift di Kasir</button></section>`;
  const bal=balances(shift);
  if(ui.closeStep===0){
    return `<section class="card"><h2>Tutup Kasir</h2><p class="muted">Input nominal tunai fisik dan nominal setiap pilihan non-tunai.</p>
    <form id="close-count-form" class="grid grid2 mt">
      <div class="field"><label>Nominal Tunai Fisik</label><input name="cash" type="number" min="0" required value="${Math.round(bal.cash)}"><span class="small muted">Menurut sistem: ${money(bal.cash)}</span></div>
      ${NON_CASH.map(m=>`<div class="field"><label>${m}</label><input name="${m}" type="number" min="0" required value="${Math.round(bal.byMethod[m])}"><span class="small muted">Menurut sistem: ${money(bal.byMethod[m])}</span></div>`).join("")}
      <div class="field"><label>&nbsp;</label><button class="btn">Lanjut</button></div>
    </form></section>`;
  }
  if(ui.closeStep===1){
    const diffCash=num(ui.closeCounts.cash)-bal.cash;
    return `<section class="card"><h2>Cetak Tutup Kasir</h2>
    <div class="summary-row"><span>Saldo Tunai sistem</span><strong>${money(bal.cash)}</strong></div>
    <div class="summary-row"><span>Nominal tunai input</span><strong>${money(ui.closeCounts.cash)}</strong></div>
    <div class="summary-row"><span>Selisih tunai</span><strong>${money(diffCash)}</strong></div>
    ${NON_CASH.map(m=>`<div class="summary-row"><span>${m}</span><strong>${money(ui.closeCounts[m])} / sistem ${money(bal.byMethod[m])}</strong></div>`).join("")}
    <div class="actions mt"><button class="btn secondary" data-action="print-product-sales">Cetak Penjualan Produk</button>
    <button class="btn" data-action="print-omzet">Cetak Omset</button>
    <button class="btn success" data-action="close-to-attendance">Lanjut Absensi Karyawan Pulang</button></div></section>`;
  }
  const masuk=outletEmployees().filter(e=>e.status==="Masuk");
  return `<section class="card"><h2>Absensi Karyawan Pulang</h2><p class="muted">Hanya karyawan yang sudah Absensi Masuk. Klik nama lalu input PIN. Semua status Masuk wajib absensi pulang sebelum Tutup Kasir selesai.</p>
  ${masuk.length?`<div class="grid grid3">${masuk.map(e=>`<button class="btn secondary" data-action="attendance-out" data-id="${e.id}">${esc(e.name)} — Absensi Pulang</button>`).join("")}</div>`
  :`<div class="success-box">Semua karyawan sudah berstatus Libur.</div><button class="btn success mt" data-action="finish-close">Selesaikan Tutup Kasir</button>`}
  </section>`;
}
function briefingHtml(){
  const bal=balances(), rec=recommendation(), low=lowStock(), masuk=outletEmployees().filter(e=>e.status==="Masuk");
  return `${modalHead("BRIEFING HARI INI",`${currentBranch()?.name} · ${currentOutlet()?.name} · ${fmtDay(new Date())}`)}
  <div class="grid grid3">${stat("Saldo Awal",money(bal.opening))}${stat("Saldo Tunai",money(bal.cash))}${stat("Saldo Non-Tunai",money(bal.nonCash))}</div>
  <h3 class="mt">Karyawan Masuk</h3><p>${masuk.length?masuk.map(e=>esc(e.name)).join(", "):"Belum ada karyawan Masuk."}</p>
  <h3>Stok yang Harus Dijual</h3><ol>${rec.map(p=>`<li>${esc(p.name)} — stok ${p.stock}</li>`).join("")}</ol>
  <h3>Stok yang Harus Di Order</h3><p>${low.length} produk dengan stok kurang dari 20.</p>
  <div class="notice">Pengingat: pilih nama karyawan berstatus Masuk pada setiap transaksi.</div>
  <button class="btn block mt" data-action="close-modal">Mulai</button>`;
}
function maybeBriefing(){
  if(state.mode!=="kasir")return;
  const now=new Date(); if(now.getHours()<9)return;
  const key=`${state.session.outletId}:${todayKey(now)}`;
  if(state.briefing[key])return;
  state.briefing[key]=now.toISOString(); save();
  setRobo("Briefing hari ini siap!","wave");
  setTimeout(()=>openModal(briefingHtml(),true),250);
}
setInterval(()=>{ if(state.session&&state.mode==="kasir") maybeBriefing(); },60000);

function download(name,content,type="text/plain"){
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([content],{type})); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),500);
}
function parseCsv(text){
  const rows=[]; let row=[],cell="",quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];
    if(c==='"'&&quoted&&n==='"'){cell+='"';i++;}
    else if(c==='"')quoted=!quoted;
    else if(c===","&&!quoted){row.push(cell.trim());cell="";}
    else if((c==="\n"||c==="\r")&&!quoted){if(cell||row.length){row.push(cell.trim());rows.push(row);}row=[];cell="";if(c==="\r"&&n==="\n")i++;}
    else cell+=c;
  }
  if(cell||row.length){row.push(cell.trim());rows.push(row);}
  return rows.filter(r=>r.some(Boolean));
}
async function importProducts(file){
  const rows=parseCsv(await file.text());
  if(rows.length<2)throw new Error("File import kosong atau hanya berisi header.");
  const header=rows[0].map(h=>h.toLowerCase());
  const idx=name=>header.findIndex(h=>h.includes(name));
  const required={name:idx("nama"),code:idx("kode"),cost:idx("modal"),price:idx("jual"),stock:idx("stok"),category:idx("kategori"),status:idx("status")};
  if(Object.values(required).some(v=>v<0))throw new Error("Header CSV tidak lengkap.");
  const products=rows.slice(1).map((r,i)=>{
    const p={id:uid("produk"),name:r[required.name],code:r[required.code],cost:num(r[required.cost]),price:num(r[required.price]),
      stock:Math.trunc(num(r[required.stock])),category:r[required.category]||"Tanpa Kategori",status:r[required.status]||"Aktif"};
    if(!p.name||!p.code||r[required.cost]===""||r[required.price]===""||r[required.stock]==="")throw new Error(`Baris ${i+2} error. Seluruh import dibatalkan.`);
    if(!["Aktif","Nonaktif"].includes(p.status))throw new Error(`Status baris ${i+2} harus Aktif/Nonaktif. Seluruh import dibatalkan.`);
    return p;
  });
  products.forEach(p=>{if(!state.categories.some(c=>c.toLowerCase()===p.category.toLowerCase()))state.categories.push(p.category);});
  state.products[state.session.outletId]=products; save(); render(); toast(`Import berhasil: master outlet menjadi ${products.length} produk.`);
}
function attendance(employee,type,pin=null){
  if(pin===null){
    openModal(`${modalHead(`Absensi ${type}`,employee.name)}
    <form id="attendance-form" class="grid"><input type="hidden" name="employeeId" value="${employee.id}"><input type="hidden" name="type" value="${type}">
    <div class="field"><label>PIN ${esc(employee.name)}</label><input name="pin" type="password" inputmode="numeric" autocomplete="off" required placeholder="Masukkan PIN"></div>
    <div class="actions"><button type="button" class="btn secondary" data-action="close-modal">Batal</button><button class="btn">Simpan Absensi ${type}</button></div></form>`);
    setTimeout(()=>document.querySelector('#attendance-form input[name="pin"]')?.focus(),50);
    return;
  }
  if(String(pin)!==String(employee.pin))return toast("PIN salah. Status tidak berubah.");
  const now=new Date().toISOString();
  if(type==="Masuk"){employee.status="Masuk";employee.lastIn=now;}
  else{employee.status="Libur";employee.lastOut=now;}
  state.attendance.push({id:uid("absensi"),employeeId:employee.id,employeeName:employee.name,branchId:employee.branchId,outletId:employee.outletId,type,time:now});
  closeModal(); save(); render(); toast(`${employee.name} berhasil Absensi ${type}.`);
}
function printShiftReport(kind){
  const shift=activeShift(), bal=balances(shift), txs=shiftTransactions(shift).filter(t=>t.status==="Berhasil");
  let content="";
  if(kind==="produk"){
    const map={}; txs.forEach(t=>t.items.forEach(i=>{map[i.name]=map[i.name]||{qty:0,total:0};map[i.name].qty+=i.qty;map[i.name].total+=i.qty*i.price;}));
    content=`<h2>Penjualan Produk</h2>${Object.entries(map).map(([n,v])=>`<div class="row"><span>${esc(n)} × ${v.qty}</span><span>${money(v.total)}</span></div>`).join("")||"<p>Tidak ada penjualan.</p>"}`;
  }else{
    content=`<h2>Cetak Omset</h2><div class="row"><span>Omset</span><strong>${money(txs.reduce((s,t)=>s+t.total,0))}</strong></div>
    <div class="row"><span>Saldo Awal</span><span>${money(bal.opening)}</span></div>
    <div class="row"><span>Saldo Tunai</span><span>${money(bal.cash)}</span></div>
    ${NON_CASH.map(m=>`<div class="row"><span>${m}</span><span>${money(bal.byMethod[m])}</span></div>`).join("")}
    <div class="row"><span>Pengeluaran</span><span>${money(bal.expenses)}</span></div>
    <div class="row"><span>Void</span><span>${shiftTransactions(shift).filter(t=>t.status==="Void").length}</span></div>`;
  }
  printHtml(`<div class="receipt"><h2>${esc(currentOutlet()?.name)}</h2><div class="center">${fmtDate(new Date())}</div><hr>${content}<hr><div class="center">Tutup Kasir</div></div>`);
}

document.addEventListener("click",e=>{
  const el=e.target.closest("[data-action]"); if(!el)return;
  const action=el.dataset.action;
  if(action==="sample-setup")createSampleSetup();
  else if(action==="show-login"){ui.authScreen="login";render();}
  else if(action==="show-setup"){ui.authScreen="setup";render();}
  else if(action==="setup-again"){state.session=null;ui.authScreen="setup";save();render();}
  else if(action==="logout"){state.session=null;ui.authScreen="login";save();render();}
  else if(action==="nav"){state.view=el.dataset.view;save();render();}
  else if(action==="mode"){state.mode=el.dataset.mode;state.view="dashboard";save();render();}
  else if(action==="low-stock"){
    const rows=lowStock(); openModal(`${modalHead("Stok yang Harus Di Order","Stok QTY kurang dari 20")}
    ${rows.length?`<div class="table-wrap"><table><thead><tr><th>Nama Barang</th><th>Kode Produk</th><th>Kategori</th><th>Stok</th></tr></thead><tbody>
    ${rows.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.code)}</td><td>${esc(p.category)}</td><td>${p.stock}</td></tr>`).join("")}</tbody></table></div>`:'<div class="empty">Tidak ada produk yang harus diorder.</div>'}`);
  }
  else if(action==="add-cart"){
    const p=outletProducts().find(x=>x.id===el.dataset.id); if(!p)return;
    const existing=cart().find(i=>i.productId===p.id);
    if(existing)existing.qty+=1; else cart().push({productId:p.id,name:p.name,code:p.code,cost:p.cost,price:p.price,qty:1});
    ui.search=""; ui.searchVisible=false; save(); render();
    const input=$("#product-search"); if(input)input.focus();
  }
  else if(action==="remove-cart"){cart().splice(Number(el.dataset.index),1);save();render();}
  else if(action==="clear-cart"){state.carts[state.session.outletId]=[];save();render();}
  else if(action==="pay-type"){ui.payType=el.dataset.type;render();}
  else if(action==="cash-quick"){ui.received=el.dataset.value==="Uang Pas"?payableAfterPoints():ui.received+Number(el.dataset.value);render();}
  else if(action==="checkout")checkout();
  else if(action==="close-modal")closeModal();
  else if(action==="modal-backdrop"&&e.target===el)closeModal();
  else if(action==="view-receipt"){const tx=state.transactions.find(t=>t.id===el.dataset.id); if(tx)showReceiptChoice(tx);}
  else if(action==="print-receipt"){const tx=state.transactions.find(t=>t.id===el.dataset.id); if(tx)printHtml(receiptHtml(tx));}
  else if(action==="digital-receipt"){
    const tx=state.transactions.find(t=>t.id===el.dataset.id); if(!tx)return;
    const text=`Struk ${currentOutlet()?.name}\nKode: ${tx.code}\nTotal: ${money(tx.total)}\n${tx.items.map(i=>`${i.name} x${i.qty} = ${money(i.qty*i.price)}`).join("\n")}`;
    openModal(`${modalHead("Kirim Digital","Prototipe: salin teks struk atau buka WhatsApp.")}
    <textarea class="input" rows="9" readonly>${esc(text)}</textarea>
    <div class="actions mt"><button class="btn secondary" data-action="copy-digital" data-text="${esc(text)}">Salin Struk</button>
    <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">Kirim via WhatsApp</a></div>`);
  }
  else if(action==="copy-digital"){navigator.clipboard?.writeText(el.dataset.text);toast("Teks struk disalin.");}
  else if(action==="void-tx")voidTransaction(el.dataset.id);
  else if(action==="expense-modal"){ui.expenseDraft={};openModal(`${modalHead("Pengeluaran Kasir","Nama Karyawan · Kategori Biaya · Nominal Pembayaran · Biaya · Lampiran")}${expenseFormHtml()}`);}
  else if(action==="expense-category-guide"){captureExpenseDraft();openModal(expenseCategoryGuideHtml(),true);}
  else if(action==="expense-category-pick"){ui.expenseDraft={...(ui.expenseDraft||{}),category:el.dataset.category,newCategory:""};returnToExpenseForm();}
  else if(action==="expense-category-back")returnToExpenseForm();
  else if(action==="delete-expense"){if(confirm("Hapus pengeluaran ini? Saldo Tunai akan berubah.")){state.expenses=state.expenses.filter(x=>x.id!==el.dataset.id);save();render();}}
  else if(action==="product-tab"){ui.productTab=el.dataset.tab;render();}
  else if(action==="edit-product"){ui.editingProductId=el.dataset.id;ui.productTab="master";render();window.scrollTo({top:0,behavior:"smooth"});}
  else if(action==="cancel-product-edit"){ui.editingProductId="";render();}
  else if(action==="delete-product"){
    const p=outletProducts().find(x=>x.id===el.dataset.id);
    if(p&&confirm(`Hapus permanen ${p.name}?`)){state.products[state.session.outletId]=outletProducts().filter(x=>x.id!==p.id);save();render();toast("Produk dihapus permanen.");}
  }
  else if(action==="delete-category"){
    const name=el.dataset.name;
    if(confirm(`Hapus kategori ${name}? Produknya dipindahkan ke Tanpa Kategori.`)){
      Object.values(state.products).flat().forEach(p=>{if(p.category===name)p.category="Tanpa Kategori";});
      state.categories=state.categories.filter(c=>c!==name);save();render();
    }
  }
  else if(action==="download-template")download("template-import-produk.csv","Nama Barang,Kode Produk,Harga Modal,Harga Jual,Stok,Kategori,Status\nContoh Barang,ABC,10000,15000,20,Minuman,Aktif\n","text/csv");
  else if(action==="edit-member"){ui.editingMemberId=el.dataset.id;render();}
  else if(action==="cancel-member-edit"){ui.editingMemberId="";render();}
  else if(action==="delete-member"){if(confirm("Hapus member ini? Riwayat transaksi tetap tersimpan.")){state.members=state.members.filter(m=>m.id!==el.dataset.id);save();render();}}
  else if(action==="edit-employee"){ui.editingEmployeeId=el.dataset.id;render();}
  else if(action==="cancel-employee-edit"){ui.editingEmployeeId="";render();}
  else if(action==="delete-employee"){if(confirm("Hapus karyawan ini?")){state.employees=state.employees.filter(x=>x.id!==el.dataset.id);save();render();}}
  else if(action==="attendance-in"||action==="attendance-out"){
    const emp=state.employees.find(x=>x.id===el.dataset.id); if(emp)attendance(emp,action==="attendance-in"?"Masuk":"Pulang");
  }
  else if(action==="report-tab"){ui.reportTab=el.dataset.tab;render();}
  else if(action==="export-report"){
    const rows=[["Kode","Waktu","Karyawan","Member","Total","Pembayaran","Status"],...filteredTransactions().map(t=>[t.code,t.createdAt,t.employeeName,t.memberName,t.total,t.payment.type,t.status])];
    download(`laporan-${ui.reportTab.toLowerCase().replaceAll(" ","-")}.csv`,rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\n"),"text/csv");
  }
  else if(action==="print-report")printHtml(`<div style="font-family:sans-serif"><h1>Laporan ${esc(ui.reportTab)}</h1>${$("#report-body")?.innerHTML||""}</div>`);
  else if(action==="ai-quick"){askAI(el.dataset.q);}
  else if(action==="robo-click"){state.view="ai";save();render();}
  else if(action==="robo-demo"){state.roboHidden=false;save();render();setRobo(el.dataset.text,el.dataset.mood);}
  else if(action==="toggle-robo"){state.roboHidden=!state.roboHidden;save();render();}
  else if(action==="print-product-sales")printShiftReport("produk");
  else if(action==="print-omzet")printShiftReport("omzet");
  else if(action==="close-to-attendance"){ui.closeStep=2;render();}
  else if(action==="finish-close"){
    const shift=activeShift(); if(!shift)return;
    shift.closedAt=new Date().toISOString(); shift.closeCounts=ui.closeCounts; ui.closeStep=0; ui.closeCounts={};
    state.view="dashboard"; save(); render(); setRobo("Tutup Kasir selesai. Sampai jumpa!","wave"); toast("Shift berhasil ditutup.");
  }
  else if(action==="export-state")download("cadangan-pos-robokasir.json",JSON.stringify(state,null,2),"application/json");
  else if(action==="reset-state"){
    if(confirm("Reset semua data prototipe di browser ini?")){localStorage.removeItem(STORAGE_KEY);state=defaultState();ui.authScreen="setup";render();}
  }
});
function askAI(question){
  state.chat.push({role:"user",html:esc(question)});
  state.chat.push({role:"ai",html:answerAI(question)});
  state.view="ai"; save(); render();
  const chat=$("#ai-chat"); if(chat)chat.scrollTop=chat.scrollHeight;
}
document.addEventListener("input",e=>{
  if(e.target.id==="product-search"){ui.search=e.target.value;ui.searchVisible=Boolean(ui.search);render();const input=$("#product-search");input.focus();input.setSelectionRange(input.value.length,input.value.length);}
  else if(e.target.id==="discount-value"){ui.discountValue=num(e.target.value);}
  else if(e.target.id==="received"){ui.received=num(e.target.value);}
  else if(e.target.id==="split-cash"){ui.splitCash=num(e.target.value);}
  else if(e.target.id==="redeem-points"){ui.redeemPoints=num(e.target.value);}
});
document.addEventListener("change",e=>{
  if(e.target.id==="login-branch"){ui.loginBranch=e.target.value;ui.loginOutlet="";render();}
  else if(e.target.id==="login-outlet"){ui.loginOutlet=e.target.value;render();}
  else if(e.target.id==="employee-select"){ui.employeeId=e.target.value;}
  else if(e.target.id==="member-select"){ui.memberId=e.target.value;ui.redeemPoints=0;render();}
  else if(e.target.id==="discount-type"){ui.discountType=e.target.value;render();}
  else if(e.target.id==="discount-value"||e.target.id==="redeem-points"||e.target.id==="split-cash"||e.target.id==="received"){render();}
  else if(e.target.id==="pay-method"){ui.payMethod=e.target.value;}
  else if(e.target.id==="split-method"){ui.splitMethod=e.target.value;}
  else if(e.target.id==="report-from"){ui.reportFrom=e.target.value;render();}
  else if(e.target.id==="report-to"){ui.reportTo=e.target.value;render();}
  else if(e.target.id==="report-method"){ui.reportMethod=e.target.value;render();}
  else if(e.target.id==="report-status"){ui.reportStatus=e.target.value;render();}
  else if(e.target.classList.contains("qty-input")){
    const item=cart()[Number(e.target.dataset.index)]; const qty=Math.trunc(num(e.target.value));
    if(item&&qty>0)item.qty=qty; save(); render();
  }
  else if(e.target.classList.contains("nominal-input")){
    const item=cart()[Number(e.target.dataset.index)]; if(!item)return;
    if(item.price>0){const qty=Math.floor(num(e.target.value)/item.price); if(qty>0)item.qty=qty; else toast("Nominal lebih kecil dari harga satu barang, QTY tidak diubah.");}
    else toast("Harga Jual Rp0, QTY diisi manual.");
    save(); render();
  }
});
document.addEventListener("focusin",e=>{
  if(e.target.classList?.contains("qty-input")){e.target.dataset.old=e.target.value;e.target.value="";}
});
document.addEventListener("focusout",e=>{
  if(e.target.classList?.contains("qty-input")&&e.target.value===""){e.target.value=e.target.dataset.old||1;}
});
document.addEventListener("submit",async e=>{
  e.preventDefault(); const form=e.target, data=new FormData(form);
  try{
    if(form.id==="setup-form"){
      let branch=state.branches.find(b=>b.name.toLowerCase()===String(data.get("branch")).trim().toLowerCase());
      if(!branch){branch={id:uid("cabang"),name:String(data.get("branch")).trim()};state.branches.push(branch);}
      const outlet={id:uid("outlet"),branchId:branch.id,name:String(data.get("outlet")).trim(),head:String(data.get("head")).trim(),
        password:String(data.get("password")),address:String(data.get("address")||""),phone:String(data.get("phone")||"")};
      state.outlets.push(outlet); seedOutletData(outlet); state.setupDone=true; ui.authScreen="login"; ui.loginBranch=branch.id; ui.loginOutlet=outlet.id;
      save(); render(); toast("Cabang dan outlet berhasil dibuat.");
    }
    else if(form.id==="login-form"){
      const outlet=state.outlets.find(o=>o.id===ui.loginOutlet);
      if(!outlet||String(data.get("password"))!==outlet.password)return toast("Password Kepala Outlet salah.");
      state.session={branchId:outlet.branchId,outletId:outlet.id,head:outlet.head}; state.mode="admin"; state.view="dashboard";
      save(); render(); setRobo(`Halo ${outlet.head}, selamat datang di ${outlet.name}.`,"wave");
    }
    else if(form.id==="open-shift-form"){
      const opening=data.get("opening"); if(opening===""||num(opening)<0)return toast("Modal awal wajib diinput.");
      state.shifts.push({id:uid("shift"),branchId:state.session.branchId,outletId:state.session.outletId,opening:num(opening),startedAt:new Date().toISOString(),closedAt:""});
      save(); render(); toast("Shift berhasil dibuka.");
    }
    else if(form.id==="expense-form")saveExpense(form);
    else if(form.id==="attendance-form"){
      const emp=state.employees.find(x=>x.id===String(data.get("employeeId")));
      if(emp)attendance(emp,String(data.get("type")),String(data.get("pin")));
    }
    else if(form.id==="void-form")voidTransaction(String(data.get("txId")),String(data.get("reason")).trim());
    else if(form.id==="product-form"){
      const values={name:String(data.get("name")).trim(),code:String(data.get("code")).trim(),cost:num(data.get("cost")),price:num(data.get("price")),
        stock:Math.trunc(num(data.get("stock"))),category:String(data.get("category")),status:String(data.get("status"))};
      if(!values.code)return toast("Kode Produk wajib diisi.");
      if(ui.editingProductId)Object.assign(outletProducts().find(p=>p.id===ui.editingProductId),values);
      else outletProducts().push({id:uid("produk"),...values});
      ui.editingProductId=""; save(); render(); toast("Produk tersimpan.");
    }
    else if(form.id==="bulk-form"){
      $$("tbody tr",form).forEach(row=>{
        const p=outletProducts().find(x=>x.id===row.dataset.id); if(!p)return;
        p.code=$('[name="code"]',row).value.trim()||p.code; p.cost=num($('[name="cost"]',row).value);
        p.price=num($('[name="price"]',row).value); p.stock=Math.trunc(num($('[name="stock"]',row).value));
        p.category=$('[name="category"]',row).value; p.status=$('[name="status"]',row).value;
      }); save(); render(); toast("Edit massal tersimpan.");
    }
    else if(form.id==="price-code-form"||form.id==="price-code-category-form"){
      const code=String(data.get("code")), category=String(data.get("category")||""), percent=num(data.get("percent"));
      let count=0;
      outletProducts().forEach(p=>{if(p.code===code&&(!category||p.category===category)){p.price=roundSellingPrice(p.cost*(1+percent/100));count++;}});
      save(); render(); toast(`${count} harga jual diperbarui dengan pembulatan.`);
    }
    else if(form.id==="import-form"){
      const file=form.querySelector('input[name="file"]').files[0]; await importProducts(file);
    }
    else if(form.id==="category-form"){
      const name=String(data.get("name")).trim();
      if(state.categories.some(c=>c.toLowerCase()===name.toLowerCase()))return toast("Kategori sudah ada.");
      state.categories.splice(state.categories.length-1,0,name); save(); render();
    }
    else if(form.id==="member-form"){
      const code=String(data.get("code")).trim();
      if(state.members.some(m=>m.code.toLowerCase()===code.toLowerCase()&&m.id!==ui.editingMemberId))return toast("Kode Member wajib unik.");
      const values={code,name:String(data.get("name")).trim(),phone:String(data.get("phone")||""),tier:String(data.get("tier")),
        points:Math.max(0,Math.trunc(num(data.get("points")))),pointsYear:new Date().getFullYear(),status:String(data.get("status"))};
      if(ui.editingMemberId)Object.assign(state.members.find(m=>m.id===ui.editingMemberId),values);
      else state.members.push({id:uid("member"),...values});
      ui.editingMemberId=""; save(); render(); toast("Member tersimpan.");
    }
    else if(form.id==="employee-form"){
      const values={shift1:String(data.get("shift1")),name:String(data.get("name")).trim(),pin:String(data.get("pin"))};
      if(ui.editingEmployeeId)Object.assign(state.employees.find(x=>x.id===ui.editingEmployeeId),values);
      else state.employees.push({id:uid("karyawan"),...values,branchId:state.session.branchId,outletId:state.session.outletId,status:"Libur",lastIn:"",lastOut:""});
      ui.editingEmployeeId=""; save(); render(); toast("Karyawan tersimpan.");
    }
    else if(form.id==="ai-form"){askAI(String(data.get("question")));}
    else if(form.id==="close-count-form"){
      ui.closeCounts={cash:num(data.get("cash"))}; NON_CASH.forEach(m=>ui.closeCounts[m]=num(data.get(m)));
      ui.closeStep=1; render();
    }
    else if(form.id==="password-form"){
      currentOutlet().password=String(data.get("password")); save(); toast("Password Kepala Outlet diperbarui."); form.reset();
    }
  }catch(err){ toast(err.message||"Terjadi kesalahan."); }
});
render();
