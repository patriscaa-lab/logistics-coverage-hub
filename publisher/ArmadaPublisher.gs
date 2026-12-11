/** Publisher privat: hanya memproyeksikan spesifikasi armada nonkomersial dari Central Master. */
const ARMADA_COLUMNS_ = [
  'Kode Armada','Nama Armada','Kelas Armada','Tipe Karoseri','Basis Ukuran',
  'Panjang Muat (m)','Lebar Muat (m)','Tinggi Muat (m)','Volume Geometris (m³)',
  'Payload Min Ref (kg)','Payload Maks Ref (kg)','Lebar Pintu (m)','Tinggi Pintu (m)',
  'Akses Muat','Perlindungan Cuaca','Contoh Material','Batasan / Risiko',
  'Kebutuhan Handling','Aturan Stacking','Layanan Umum','Status Verifikasi',
  'Sumber Referensi','URL Sumber','Tanggal Cek Sumber','Catatan Load Planner'
];
const ARMADA_NUMERIC_COLUMNS_ = new Set([5,6,7,8,9,10,11,12]);

function publishArmadaCatalog_() {
  const props = PropertiesService.getScriptProperties();
  const srcId = props.getProperty('CENTRAL_MASTER_ID');
  const dstId = props.getProperty('OPS_SPREADSHEET_ID');
  if (!srcId || !dstId || srcId === dstId) throw new Error('Sumber/tujuan Armada Catalog harus terpisah.');
  const src = SpreadsheetApp.openById(srcId).getSheetByName('Master Armada');
  if (!src) throw new Error('Tab Master Armada tidak ditemukan.');
  const lastRow = src.getLastRow();
  if (lastRow < 2 || lastRow > 202) throw new Error('Jumlah baris Master Armada tidak sesuai.');
  const values = src.getRange(1,1,lastRow,ARMADA_COLUMNS_.length).getValues();
  if (ARMADA_COLUMNS_.some((name,i)=>String(values[0][i]).trim() !== name)) {
    throw new Error('Header Master Armada berubah. Sinkronisasi dibatalkan.');
  }
  const ids = new Set();
  const records = values.slice(1).filter(row=>row.some(x=>x !== '' && x !== null)).map(row => {
    const out = row.map((raw,i) => {
      if (ARMADA_NUMERIC_COLUMNS_.has(i)) {
        if (raw === '' || raw === null) return '';
        const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
        if (!Number.isFinite(n) || n < 0 || n > 1000000) throw new Error('Angka tidak valid pada Master Armada.');
        return n;
      }
      // Hanya kolom master armada whitelist; hindari evaluasi formula pada salinan operasional.
      const s = String(raw === null || raw === undefined ? '' : raw).trim().slice(0,600);
      return /^[=+@]/.test(s) ? "'" + s : s;
    });
    if (!/^ARM-\d{3,6}$/.test(out[0]) || !out[1] || ids.has(out[0])) throw new Error('Kode/nama armada duplikat atau tidak valid.');
    if (![5,6,7,9,10].every(i=>typeof out[i] === 'number' && out[i] > 0)) throw new Error('Dimensi/payload armada belum valid: ' + out[0]);
    if (out[9] > out[10]) throw new Error('Payload minimum melebihi maksimum: ' + out[0]);
    if (out[22] && !/^https:\/\//i.test(out[22])) throw new Error('URL sumber armada bukan HTTPS.');
    ids.add(out[0]);
    return out;
  });
  const basicId=String(props.getProperty('OPS_BASIC_SPREADSHEET_ID')||'').trim();
  if(basicId&&(basicId===srcId||basicId===dstId))throw new Error('OPS_BASIC_SPREADSHEET_ID harus terpisah.');
  const targets=basicId?[dstId,basicId]:[dstId];
  const updatedAt=new Date().toISOString();
  targets.forEach(targetId=>{
    const dstBook=SpreadsheetApp.openById(targetId);
    const tab=dstBook.getSheetByName('Armada Catalog')||dstBook.insertSheet('Armada Catalog');
    if(tab.getLastColumn()>ARMADA_COLUMNS_.length&&tab.getLastRow()>0)throw new Error('Lebar Armada Catalog tidak sesuai.');
    const output=[['ARMADA_CATALOG_V1',updatedAt,...Array(ARMADA_COLUMNS_.length-2).fill('')],ARMADA_COLUMNS_,...records];
    const writeRows=Math.max(output.length,tab.getLastRow());
    while(output.length<writeRows)output.push(Array(ARMADA_COLUMNS_.length).fill(''));
    if(tab.getMaxRows()<writeRows)tab.insertRowsAfter(tab.getMaxRows(),writeRows-tab.getMaxRows());
    if(tab.getMaxColumns()<ARMADA_COLUMNS_.length)tab.insertColumnsAfter(tab.getMaxColumns(),ARMADA_COLUMNS_.length-tab.getMaxColumns());
    tab.getRange(1,1,writeRows,ARMADA_COLUMNS_.length).setValues(output.map(row=>row.concat(Array(ARMADA_COLUMNS_.length-row.length).fill(''))));
  });
  SpreadsheetApp.flush();
  return {armada:records.length,updatedAt,targets:targets.length};
}

/** Sinkronisasi katalog saja, tanpa menulis harga/rute. Jalankan sebagai owner. */
function syncArmadaCatalog() {
  const props=PropertiesService.getScriptProperties();
  const owner=String(props.getProperty('PUBLISHER_OWNER_EMAIL')||'').trim().toLowerCase();
  const me=String(Session.getEffectiveUser().getEmail()||'').trim().toLowerCase();
  if (!owner || owner !== me) throw new Error('Hanya owner publisher yang boleh sinkronisasi.');
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Sinkronisasi lain sedang berjalan.');
  try { return publishArmadaCatalog_(); }
  finally { lock.releaseLock(); }
}
