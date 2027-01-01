import { useEffect, useRef, useState } from 'react';

type Tariff={id:string;region:string;service:string;base:number;perKm:number;min:number;deleted?:boolean};
type Nego={id:string;region:string;service:string;minPct:number;maxPct:number;step:number;active:boolean;deleted?:boolean};
type Rev={id:string;driver:string;user:string;stars:number;comment:string;source:string;deleted?:boolean};
type Data={tariffs:Tariff[];nego:Nego[];reviews:Rev[];deletedTabs:string[]};
const DEF:Data={tariffs:[{id:'jakarta-motor',region:'jakarta',service:'Motor',base:6000,perKm:2800,min:10000}],nego:[{id:'jakarta-motor',region:'jakarta',service:'Motor',minPct:80,maxPct:130,step:1000,active:true}],reviews:[{id:'sim-1',driver:'Driver Simulasi',user:'Pengguna Contoh',stars:5,comment:'Pelayanan ramah dan cepat.',source:'simulasi'},{id:'sim-2',driver:'Driver Simulasi 2',user:'Pengguna Contoh 2',stars:4,comment:'Perjalanan nyaman.',source:'simulasi'}],deletedTabs:[]};
const clone=(x:any)=>JSON.parse(JSON.stringify(x));
async function api(path:string,opt?:any){const t=localStorage.getItem('kamoj_token')||localStorage.getItem('token')||'';const r=await fetch(path,{headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},...opt});if(!r.ok)throw new Error(String(r.status));return r.json();}

export default function AdminManagePanel({tab,onBack}:{tab:string;onBack:()=>void}){
 const [data,setData]=useState<Data>(DEF);const [msg,setMsg]=useState('');const hist=useRef<Data[]>([]);
 const [tf,setTf]=useState({region:'jakarta',service:'Motor',base:6000,perKm:2800,min:10000});
 const [nf,setNf]=useState({region:'jakarta',service:'Motor',minPct:80,maxPct:130,step:1000,active:true});
 useEffect(()=>{api('/api/admin/config').then((r:any)=>{if(r&&r.data)setData({...DEF,...r.data});}).catch(()=>{try{const s=localStorage.getItem('kamoj_admin_config');if(s)setData({...DEF,...JSON.parse(s)});}catch{}});
  api('/api/admin/reviews').then((r:any)=>{const rows=(r.reviews||r||[]).map((x:any)=>({id:String(x.id),driver:x.driverName||x.driver||'Driver',user:x.userName||x.user||'Pengguna',stars:Number(x.stars||x.rating||5),comment:x.comment||'',source:'asli'}));if(rows.length)setData((d:any)=>({...d,reviews:[...rows,...d.reviews.filter((y:any)=>y.source==='simulasi')]}));}).catch(()=>{});},[]);
 const save=async(next:Data,label:string)=>{hist.current.push(clone(data));setData(next);localStorage.setItem('kamoj_admin_config',JSON.stringify(next));try{await api('/api/admin/config',{method:'POST',body:JSON.stringify({data:next,action:label,tab})});setMsg(label+' tersimpan di backend/database + audit. Ctrl+Z / Kembalikan untuk undo.');}catch{setMsg(label+' tersimpan lokal; backend belum merespons.');}};
 const undo=async()=>{const prev=hist.current.pop();if(!prev){setMsg('Tidak ada perubahan untuk dikembalikan.');return;}setData(prev);localStorage.setItem('kamoj_admin_config',JSON.stringify(prev));try{await api('/api/admin/config',{method:'POST',body:JSON.stringify({data:prev,action:'undo',tab})});}catch{}setMsg('Dikembalikan (undo). Data database tetap ada (soft delete).');};
 useEffect(()=>{const h=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();}};window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h);});
 const btn='px-3 py-1.5 rounded-lg border text-sm font-semibold';
 const inp='border rounded-lg px-2 py-1.5 w-full text-sm';
 const showTariff=['tarif','simulasi'].includes(tab);const showRating=['rating','driver','simulasi'].includes(tab);
 return <div className="mb-4 rounded-2xl border bg-white p-4 shadow-sm">
  <div className="flex flex-wrap gap-2 items-center mb-3"><strong className="mr-2">Dashboard Admin</strong>
   <button className={btn} onClick={onBack}>Kembali</button>
   <button className={btn} onClick={()=>save({...data,deletedTabs:[...new Set([...data.deletedTabs,tab])]},'Hapus tab '+tab+' (soft delete)')}>Hapus</button>
   <button className={btn} onClick={()=>save(clone(DEF),'Reset')}>Reset</button>
   <button className={btn} onClick={undo}>Kembalikan (Ctrl+Z)</button>
   {data.deletedTabs.includes(tab)&&<span className="text-red-600 text-sm">Tab ini ditandai hapus (soft delete, database tetap). Tekan Kembalikan/Ctrl+Z.</span>}
  </div>
  {msg&&<p className="text-sm text-emerald-700 mb-3">{msg}</p>}
  {showTariff&&<div className="grid md:grid-cols-2 gap-4">
   <section><h3 className="font-bold mb-2">Tarif Wilayah</h3>
    <div className="grid grid-cols-2 gap-2">
     <input className={inp} value={tf.region} onChange={e=>setTf({...tf,region:e.target.value})} placeholder="Wilayah"/>
     <select className={inp} value={tf.service} onChange={e=>setTf({...tf,service:e.target.value})}><option>Motor</option><option>Mobil</option><option>Kurir</option><option>Kargo</option></select>
     <label className="text-xs">Tarif dasar<input type="number" className={inp} value={tf.base} onChange={e=>setTf({...tf,base:+e.target.value})}/></label>
     <label className="text-xs">Per km<input type="number" className={inp} value={tf.perKm} onChange={e=>setTf({...tf,perKm:+e.target.value})}/></label>
     <label className="text-xs">Minimum<input type="number" className={inp} value={tf.min} onChange={e=>setTf({...tf,min:+e.target.value})}/></label>
    </div>
    <div className="flex gap-2 mt-2"><button className={btn+' bg-emerald-600 text-white'} onClick={()=>{const id=(tf.region+'-'+tf.service).toLowerCase();const rest=data.tariffs.filter(x=>x.id!==id);save({...data,tariffs:[...rest,{id,...tf}]},'Simpan Wilayah '+tf.region+' '+tf.service);}}>Simpan Wilayah</button>
    <button className={btn} onClick={()=>setTf({region:'jakarta',service:'Motor',base:6000,perKm:2800,min:10000})}>Batal/Kembali</button></div>
    <ul className="mt-3 space-y-2">{data.tariffs.filter(x=>!x.deleted).map(x=><li key={x.id} className="flex flex-wrap gap-2 items-center border rounded-lg p-2 text-sm"><span className="flex-1">{x.region} · {x.service} · dasar {x.base} · per km {x.perKm} · min {x.min}</span>
     <button className={btn} onClick={()=>setTf({region:x.region,service:x.service,base:x.base,perKm:x.perKm,min:x.min})}>Edit</button>
     <button className={btn} onClick={()=>save({...data,tariffs:data.tariffs.map(y=>y.id===x.id?{...y,deleted:true}:y)},'Hapus tarif '+x.id)}>Hapus</button></li>)}</ul>
   </section>
   <section><h3 className="font-bold mb-2">Harga Tawar Driver & Pengguna</h3>
    <div className="grid grid-cols-2 gap-2">
     <input className={inp} value={nf.region} onChange={e=>setNf({...nf,region:e.target.value})} placeholder="Wilayah"/>
     <select className={inp} value={nf.service} onChange={e=>setNf({...nf,service:e.target.value})}><option>Motor</option><option>Mobil</option><option>Kurir</option><option>Kargo</option></select>
     <label className="text-xs">Batas bawah %<input type="number" className={inp} value={nf.minPct} onChange={e=>setNf({...nf,minPct:+e.target.value})}/></label>
     <label className="text-xs">Batas atas %<input type="number" className={inp} value={nf.maxPct} onChange={e=>setNf({...nf,maxPct:+e.target.value})}/></label>
     <label className="text-xs">Langkah tawar<input type="number" className={inp} value={nf.step} onChange={e=>setNf({...nf,step:+e.target.value})}/></label>
     <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={nf.active} onChange={e=>setNf({...nf,active:e.target.checked})}/>Aktif</label>
    </div>
    <div className="flex gap-2 mt-2"><button className={btn+' bg-emerald-600 text-white'} onClick={()=>{const id=(nf.region+'-'+nf.service).toLowerCase();save({...data,nego:[...data.nego.filter(x=>x.id!==id),{id,...nf}]},'Simpan tawar '+nf.region+' '+nf.service);}}>Simpan Tawar</button>
    <button className={btn} onClick={()=>save({...data,nego:clone(DEF.nego)},'Reset tawar')}>Reset</button></div>
    <ul className="mt-3 space-y-2">{data.nego.filter(x=>!x.deleted).map(x=><li key={x.id} className="flex flex-wrap gap-2 items-center border rounded-lg p-2 text-sm"><span className="flex-1">{x.region} · {x.service} · {x.minPct}%-{x.maxPct}% · langkah {x.step} · {x.active?'Aktif':'Nonaktif'}</span>
     <button className={btn} onClick={()=>setNf({region:x.region,service:x.service,minPct:x.minPct,maxPct:x.maxPct,step:x.step,active:x.active})}>Edit</button>
     <button className={btn} onClick={()=>save({...data,nego:data.nego.map(y=>y.id===x.id?{...y,deleted:true}:y)},'Hapus tawar '+x.id)}>Hapus</button></li>)}</ul>
   </section></div>}
  {showRating&&<section className="mt-4"><h3 className="font-bold mb-2">Rating & Ulasan Driver (asli + contoh simulasi)</h3>
   <div className="space-y-2">{data.reviews.filter(x=>!x.deleted).map(r=><div key={r.id} className="border rounded-lg p-3 text-sm">
    <div className="flex flex-wrap gap-2 items-center"><strong>{r.driver}</strong><span>{r.user}</span><span className="px-2 py-0.5 rounded bg-gray-100">{r.source}</span>
    <span>{[1,2,3,4,5].map(n=><button key={n} aria-label={'Bintang '+n} className={n<=r.stars?'text-amber-500 text-lg':'text-gray-300 text-lg'} onClick={()=>save({...data,reviews:data.reviews.map(y=>y.id===r.id?{...y,stars:n}:y)},'Edit bintang '+r.id)}>★</button>)}</span></div>
    <textarea className={inp+' mt-2'} value={r.comment} onChange={e=>setData({...data,reviews:data.reviews.map(y=>y.id===r.id?{...y,comment:e.target.value}:y)})}/>
    <div className="flex gap-2 mt-2"><button className={btn+' bg-emerald-600 text-white'} onClick={async()=>{if(r.source==='asli'){try{await api('/api/admin/reviews/'+r.id,{method:'PATCH',body:JSON.stringify({stars:r.stars,comment:r.comment})});}catch{}}save(data,'Simpan ulasan '+r.id);}}>Simpan</button>
    <button className={btn} onClick={()=>save({...data,reviews:data.reviews.map(y=>y.id===r.id?{...y,deleted:true}:y)},'Hapus ulasan '+r.id)}>Hapus</button>
    <button className={btn} onClick={()=>save({...data,reviews:clone(DEF.reviews)},'Reset ulasan')}>Reset</button>
    <button className={btn} onClick={undo}>Kembali/Kembalikan</button></div></div>)}</div></section>}
 </div>;
}
