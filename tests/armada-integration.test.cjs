const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
function harness(code,extras){const ctx=vm.createContext({...extras});vm.runInContext(code,ctx);return ctx;}
const headers=[
 'Kode Armada','Nama Armada','Kelas Armada','Tipe Karoseri','Basis Ukuran',
 'Panjang Muat (m)','Lebar Muat (m)','Tinggi Muat (m)','Volume Geometris (m³)',
 'Payload Min Ref (kg)','Payload Maks Ref (kg)','Lebar Pintu (m)','Tinggi Pintu (m)',
 'Akses Muat','Perlindungan Cuaca','Contoh Material','Batasan / Risiko',
 'Kebutuhan Handling','Aturan Stacking','Layanan Umum','Status Verifikasi',
 'Sumber Referensi','URL Sumber','Tanggal Cek Sumber','Catatan Load Planner'
];
const row=['ARM-001','Pickup Bak','Light','Bak terbuka','Envelope referensi',2,1.6,1.2,3.84,800,800,'','',
 'Atas','Terpal','Karton','Cek karoseri','Lashing','Tidak ditumpuk','Darat',
 'Referensi publik – verifikasi unit vendor','Sumber publik','https://example.com','2026-11-19','Perlu verifikasi'];
function books(){
 const written=new Map();
 function target(id){return {getSheetByName:()=>null,insertSheet:()=>({
  getLastColumn:()=>0,getLastRow:()=>0,getMaxRows:()=>1000,getMaxColumns:()=>26,
  getRange:()=>({setValues:values=>written.set(id,values)})})};}
 const spreadsheet={openById:id=>id==='central'?{getSheetByName:()=>({
  getLastRow:()=>2,
  getRange:()=>({getValues:()=>[headers,row]})})}:target(id)};
 return {spreadsheet,written};
}
test('Publisher mereplikasi katalog nonkomersial tanpa kolom rate',()=>{
 const {spreadsheet,written}=books();
 const ctx=harness(read('publisher/ArmadaPublisher.gs'),{
   PropertiesService:{getScriptProperties:()=>({getProperty:key=>({
     CENTRAL_MASTER_ID:'central',OPS_SPREADSHEET_ID:'priced',OPS_BASIC_SPREADSHEET_ID:'basic'
   })[key]})},SpreadsheetApp:{...spreadsheet,flush:()=>{}}
 });
 const result=ctx.publishArmadaCatalog_();
 assert.equal(result.armada,1);assert.equal(result.targets,2);
 for(const id of ['priced','basic']){
  assert.equal(written.get(id)[2][1],'Pickup Bak');
  assert.equal(written.get(id)[2][5],2);
  assert.equal(written.get(id)[1].length,25);
  assert.ok(!written.get(id)[1].some(x=>/rate|harga/i.test(x)));
 }
});
test('Basic snapshot mengosongkan harga tanpa merusak snapshot sumber',()=>{
 const {written}=books(),hub={
  loadedAt:'2026-12-11T00:00:00.000Z',
  vendors:[{id:'VND-0001'}],
  routes:[{id:'R1',prices:[{approved:'10000',offer:'8000'}]}],
  quality:{},summary:{vendors:1}
 };
 const ctx=harness(read('publisher/BasicSnapshot.gs'),{
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>({
   OPS_BASIC_SPREADSHEET_ID:'basic',CENTRAL_MASTER_ID:'central',OPS_SPREADSHEET_ID:'priced'
  })[k]})},
  SpreadsheetApp:{openById:id=>({getSheetByName:()=>null,insertSheet:()=>({
   getLastColumn:()=>0,getLastRow:()=>0,getMaxRows:()=>1000,
   getRange:()=>({setValues:rows=>written.set(id,rows)})})}),flush:()=>{}},
  assertSafeSnapshot_:()=>{},digest_:()=>'testhash'
 });
 const result=ctx.publishBasicSnapshot_(hub);
 assert.equal(result.skipped,false);
 assert.equal(hub.routes[0].prices[0].approved,'10000');
 const json=written.get('basic').slice(3).map(r=>r[1].slice(5)).join('');
 assert.deepEqual(JSON.parse(json).routes[0].prices,[]);
 assert.equal(json.includes('10000'),false);
});
test('Reader katalog menggunakan workbook basic untuk pengguna tanpa akses harga',()=>{
 const selected=[];
 const rows=[['ARMADA_CATALOG_V1','2026-12-11T00:00:00.000Z'],headers,row];
 const ctx=harness(read('apps-script/ArmadaCatalog.gs'),{
  authorize_:()=> 'viewer@gmail.com',canonicalAccount_:x=>String(x).toLowerCase().trim(),
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>({
    OPS_SPREADSHEET_ID:'priced',OPS_BASIC_SPREADSHEET_ID:'basic',
    RATE_VIEWER_EMAILS:'commercial@gmail.com'
  })[k]})},
  Sheets:{Spreadsheets:{Values:{get:(id,range)=>{selected.push({id,range});return {values:rows};}}}}
 });
 const result=ctx.getArmadaCatalog();
 assert.equal(selected[0].id,'basic');
 assert.equal(result.available,true);
 assert.equal(result.items.length,1);
 assert.equal(result.items[0].name,'Pickup Bak');
 assert.equal(result.items[0].lengthM,2);
});
test('Paket web mengimpor ArmadaGuide dan menolak pengiriman harga pada katalog',()=>{
 const code=read('apps-script/Code.gs'),catalog=read('apps-script/ArmadaCatalog.gs'),ui=read('apps-script/ArmadaGuide.html');
 assert.match(code,/createHtmlOutputFromFile\('ArmadaGuide'\)/);
 assert.match(catalog,/authorize_\(\)/);
 assert.doesNotMatch(catalog,/approved:|offer:|counter:|final:/);
 assert.match(ui,/Kandidat awal/);
});
