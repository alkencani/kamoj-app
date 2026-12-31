import Tesseract from 'tesseract.js'; import fs from 'fs'; import path from 'path';
const norm=(s:any)=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const buf=async(v:any)=>{const s=typeof v==='string'?v:(v?.dataUrl||v?.url||v?.remoteUrl||'');const m=String(s).match(/^data:[^;]+;base64,(.+)$/);if(m)return Buffer.from(m[1],'base64');if(String(s).startsWith('http')){try{const r=await fetch(s);return Buffer.from(await r.arrayBuffer());}catch{return null;}}const name=path.basename(String(s));for(const dir of [process.env.UPLOAD_DIR||'','uploads','public/uploads','/app/uploads']){if(dir){const f=path.join(dir,name);if(fs.existsSync(f))return fs.readFileSync(f);}}return null;};
async function ocr(v:any){const b=await buf(v);if(b===null||b.length<3000)return '';try{const r=await Tesseract.recognize(b,'ind+eng');return r.data.text||'';}catch{return '';}}
export async function verifyDriverDocuments(input:any){
  const d=input.documents||{};const name=norm(input.fullName);const nik=norm(input.nik);const plate=norm(input.plateNumber);const reasons:string[]=[];const details:any={};
  const checks:[string,any,string[]][]=[['ktp',d.ktp,['KTP','NIK','PROVINSI','KARTU']],['sim',d.sim,['SIM','SURATIZIN','MENGEMUDI']],['stnk',d.stnk,['STNK','TANDANOMOR','KENDARAAN']],['skck',d.skck,['SKCK','KEPOLISIAN','CATATAN']]];
  for(const [key,doc,words] of checks){const text=norm(await ocr(doc));details[key]={ocrChars:text.length};if(text.length<20){reasons.push(key.toUpperCase()+' tidak terbaca sebagai dokumen');continue;}if(words.some(w=>text.includes(w))===false)reasons.push(key.toUpperCase()+' tidak sesuai jenis dokumen');if(key==='ktp'&&nik&&text.includes(nik)===false)reasons.push('NIK pada KTP tidak sesuai data');if((key==='ktp'||key==='sim'||key==='skck')&&name&&text.includes(name)===false)reasons.push('Nama pada '+key.toUpperCase()+' tidak sesuai data');if(key==='stnk'&&plate&&text.includes(plate)===false)reasons.push('Plat pada STNK tidak sesuai data');}
  const foto=await buf(d.fotoDiri);details.fotoDiri={bytes:foto?foto.length:0};if(foto===null||foto.length<5000)reasons.push('Foto profil tidak valid/terlalu kecil');
  return {ok:reasons.length===0,reasons,details};
}
