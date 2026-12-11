/** Web app read-only: baca katalog armada nonkomersial dari salinan operasional. */
function getArmadaCatalog() {
  authorize_(); // Allowlist server-side; tidak memberikan akses harga.
  const props=PropertiesService.getScriptProperties();
  const email=authorize_();
  const viewers=String(props.getProperty('RATE_VIEWER_EMAILS')||'').split(',').map(canonicalAccount_).filter(Boolean);
  const permitted=viewers.includes(email);
  // Non-rate users MUST read a different workbook. No fallback to the priced workbook.
  const id=props.getProperty(permitted?'OPS_SPREADSHEET_ID':'OPS_BASIC_SPREADSHEET_ID');
  if(!id)throw new Error('Spreadsheet operasional belum dikonfigurasi.');
  const headers=[
    'Kode Armada','Nama Armada','Kelas Armada','Tipe Karoseri','Basis Ukuran',
    'Panjang Muat (m)','Lebar Muat (m)','Tinggi Muat (m)','Volume Geometris (m³)',
    'Payload Min Ref (kg)','Payload Maks Ref (kg)','Lebar Pintu (m)','Tinggi Pintu (m)',
    'Akses Muat','Perlindungan Cuaca','Contoh Material','Batasan / Risiko',
    'Kebutuhan Handling','Aturan Stacking','Layanan Umum','Status Verifikasi',
    'Sumber Referensi','URL Sumber','Tanggal Cek Sumber','Catatan Load Planner'
  ];
  let rows;
  try {
    const response=Sheets.Spreadsheets.Values.get(id,"'Armada Catalog'!A1:Y202",{valueRenderOption:'UNFORMATTED_VALUE'});
    rows=response.values||[];
  } catch(err) {
    console.error('ARMADA_CATALOG_READ: '+String(err&&err.message||err));
    return {available:false,items:[],message:'Katalog armada belum tersinkron. Jalankan sinkronisasi publisher.'};
  }
  const head=rows[0]||[],names=rows[1]||[];
  if(head[0]!=='ARMADA_CATALOG_V1'||!Number.isFinite(Date.parse(head[1]))||
     headers.some((h,i)=>String(names[i]||'')!==h)) {
    return {available:false,items:[],message:'Versi katalog armada belum sesuai. Hubungi administrator.'};
  }
  const number=(row,i)=>{const raw=row[i];if(raw===''||raw===null||raw===undefined)return null;const n=Number(raw);return Number.isFinite(n)&&n>=0&&n<=1000000?n:null;};
  const string=(row,i,max=600)=>typeof row[i]==='string'?row[i].slice(0,max):'';
  const seen=new Set(),items=[];
  rows.slice(2).filter(row=>row.some(x=>x!==''&&x!==null&&x!==undefined)).forEach(row=>{
    const code=string(row,0,20),name=string(row,1,140);
    if(!/^ARM-\d{3,6}$/.test(code)||!name||seen.has(code))throw new Error('Identitas armada tidak valid.');
    const lengthM=number(row,5),widthM=number(row,6),heightM=number(row,7);
    const payloadMinKg=number(row,9),payloadMaxKg=number(row,10);
    if(!lengthM||!widthM||!heightM||!payloadMaxKg||!payloadMinKg||payloadMinKg>payloadMaxKg)
      throw new Error('Dimensi atau payload referensi armada tidak valid.');
    seen.add(code);
    const sourceUrl=string(row,22,500);
    items.push({
      code,name,category:string(row,2),body:string(row,3),dimensionBasis:string(row,4),
      lengthM,widthM,heightM,volumeM3:number(row,8),payloadMinKg,payloadMaxKg,
      doorWidthM:number(row,11),doorHeightM:number(row,12),
      loadingAccess:string(row,13),weatherProtection:string(row,14),
      materialExamples:string(row,15),limitations:string(row,16),
      handling:string(row,17),stacking:string(row,18),service:string(row,19),
      verification:string(row,20),source:string(row,21),
      sourceUrl:/^https:\/\//i.test(sourceUrl)?sourceUrl:'',
      checkedAt:string(row,23),planningNote:string(row,24)
    });
  });
  return {available:true,updatedAt:String(head[1]),items};
}
