/** Salinan operasional nonkomersial: untuk user yang boleh membuka LogiScope TANPA akses harga. */
function publishBasicSnapshot_(hub) {
  const p=PropertiesService.getScriptProperties();
  const basicId=String(p.getProperty('OPS_BASIC_SPREADSHEET_ID')||'').trim();
  if(!basicId)return {skipped:true}; // Backward compatible, tidak mengubah publisher yang belum dikonfigurasi.
  const master=String(p.getProperty('CENTRAL_MASTER_ID')||'').trim();
  const priced=String(p.getProperty('OPS_SPREADSHEET_ID')||'').trim();
  if(!master||!priced||basicId===master||basicId===priced)throw new Error('OPS_BASIC_SPREADSHEET_ID harus workbook terpisah.');
  const basic={
    loadedAt:hub.loadedAt,
    vendors:hub.vendors.map(v=>Object.assign({},v)),
    routes:hub.routes.map(r=>Object.assign({},r,{prices:[]})),
    quality:Object.assign({},hub.quality),
    summary:Object.assign({},hub.summary)
  };
  assertSafeSnapshot_(basic);
  const json=JSON.stringify(basic);
  if(json.length>2000000)throw new Error('Salinan nonkomersial terlalu besar.');
  const rows=[['schema','1'],['syncedAt',basic.loadedAt],['sha256',digest_(json)]];
  for(let i=0;i<json.length;i+=30000)rows.push(['chunk','json:'+json.slice(i,i+30000)]);
  const book=SpreadsheetApp.openById(basicId);
  const sheet=book.getSheetByName('Operational Snapshot')||book.insertSheet('Operational Snapshot');
  if(sheet.getLastColumn()>2)throw new Error('Tab salinan nonkomersial hanya boleh dua kolom.');
  const height=Math.max(rows.length,sheet.getLastRow());
  while(rows.length<height)rows.push(['','']);
  if(height>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),height-sheet.getMaxRows());
  sheet.getRange(1,1,height,2).setValues(rows);
  SpreadsheetApp.flush();
  return {skipped:false,syncedAt:basic.loadedAt,vendors:basic.summary.vendors,routes:basic.routes.length};
}
