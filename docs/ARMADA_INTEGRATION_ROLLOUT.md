# Implementasi Master Armada → Armada Guide & Load Planner (LogiScope)

## Batas perubahan
Branch ini dibangun dari head PR #5 `codex/live-v8-ux-final`. Versi Apps Script live dan staging yang dipakai tim mungkin sudah berubah. **Jangan menyalin seluruh `apps-script/Code.gs` dari repository ke project live**: source final live v8 pernah diekspor privat dan tidak disimpan utuh di repo.

## Yang sudah dibuat
- `publisher/ArmadaPublisher.gs`: memvalidasi 25 header Master Armada dan memublikasikan hanya spesifikasi armada ke tab `Armada Catalog` di salinan operasional.
- `publisher/BasicSnapshot.gs`: memublikasikan snapshot vendor/rute **tanpa harga** ke workbook terpisah untuk user nonkomersial.
- `publisher/Publisher.gs`: memanggil publisher nonkomersial dan katalog armada pada sinkronisasi reguler.
- `apps-script/ArmadaCatalog.gs`: RPC yang diautentikasi dan hanya mengembalikan whitelist spesifikasi armada; sumber file mengikuti akses harga user.
- `apps-script/Snapshot.gs`: user dengan `RATE_VIEWER_EMAILS` membaca workbook harga, lainnya **wajib** membaca workbook basic terpisah. Tidak boleh fallback ke workbook harga.
- `apps-script/ArmadaGuide.html`: UI Armada Guide dengan 15 tipe dan detail, serta Load Planner dengan pemeriksaan dimensi/packing sederhana, payload, dan pintu.
- `apps-script/Code.gs`: tambahan include template `ArmadaGuide` pada `doGet`.

## Properti runtime yang wajib dipasang di publisher privat dan web app
- `OPS_SPREADSHEET_ID`: workbook operasional harga lama. **Jangan ubah nilainya.**
- `OPS_BASIC_SPREADSHEET_ID`: workbook operasional **nonkomersial**, baru dan terpisah.
- `ALLOWED_EMAILS`: tambah user baru secara eksplisit ke allowlist web app, tanpa menghapus akun lama.
- `RATE_VIEWER_EMAILS`: **jangan** tambah akun baru jika belum ada persetujuan akses harga.
- `CENTRAL_MASTER_ID`: hanya publisher; **jangan** ditambahkan ke web app.
- `PUBLISHER_OWNER_EMAIL`: hanya publisher.

Nilai identitas email/runtime tetap ada di Script Properties privat, bukan dalam GitHub yang publik.

## Urutan pemasangan aman
1. Cadangkan source **live aktual**, manifest, versi deployment, dan Script Properties (simpan privat). Bandingkan hunk terhadap branch fitur dan PR #5; jangan melakukan overwrite seluruh file.
2. Di project **publisher privat** pasang `ArmadaPublisher.gs`, `BasicSnapshot.gs` serta perubahan kecil di `Publisher.gs`. Properti `OPS_BASIC_SPREADSHEET_ID` mengarah ke workbook nonkomersial yang sudah dibuat; jangan gunakan Central Master sebagai output.
3. Jalankan `syncOperationalSnapshot()` **sekali** sebagai owner; periksa bahwa workbook priced tetap memuat data seperti sebelumnya dan workbook basic memiliki `Operational Snapshot` serta `Armada Catalog`.
4. Pastikan di workbook **basic** `Operational Snapshot` JSON `routes[].prices` selalu `[]`. Jangan lanjut jika ada harga dalam bentuk apa pun. Periksa header `ARMADA_CATALOG_V1`, jumlah armada, serta tanggal sinkronisasi. Jika ada data rate di basic, hentikan sharing/akses dan perbaiki sebelum meneruskan.
5. Di project web **staging terpisah**, port perubahan `Snapshot.gs`, `Code.gs`, dan tambahkan `ArmadaCatalog.gs` + `ArmadaGuide.html`. Jika source web live telah digabung ke 5 file yang berbeda, adaptasikan per fungsi. Konfigurasi `OPS_BASIC_SPREADSHEET_ID` pada staging.
6. Tambahkan akun baru ke `ALLOWED_EMAILS` staging saja untuk UAT. Jangan masukkan akun itu ke `RATE_VIEWER_EMAILS`.
7. UAT tiga role: (a) owner/rate viewer masih bisa melihat harga yang diperbolehkan, (b) basic user bisa membuka seluruh modul, membaca vendor/route dan armada **tanpa harga**, (c) akun di luar allowlist ditolak.
8. Validasi Armada Guide (15 kode unik), volume m³ konsisten, Load Planner dengan: berat kosong, payload lebih besar dari ref, ukuran terlampau, stacking tidak diperbolehkan, pintu sempit, dan dua orientasi barang.
9. **Setelah** UAT dan persetujuan pemilik, port delta secara selektif ke live. Periksa ulang hash source live, simpan versi rollback, buat **New version** pada deployment live yang sama. Jalankan smoke test owner dan basic user di URL `/exec`.
10. Jika ada perubahan Master Armada berikutnya, sinkronkan publisher dahulu. Refresh Data hanya membaca snapshot terbaru; tidak langsung membaca Central Master.

## Pencegahan kesalahan
- Hanya katalog spesifikasi nonkomersial yang boleh diteruskan ke JS browser melalui `getArmadaCatalog`.
- Tanggal dan basis pengukuran Master Armada dipertahankan. Nilai referensi publik **bukan ukuran kendaraan spesifik vendor**.
- Tinggi bak terbuka adalah envelope referensi, bukan selalu tinggi dinding bak.
- Load Planner memberikan **kandidat awal**, bukan otorisasi jalan, jaminan muat, atau kepastian legal payload.
- Master Armada tetap source of truth di Central Master; tidak mengubah Approved Rate Audit.
- Workbook basic diberikan hanya kepada pengguna tanpa akses harga yang memang diizinkan. Sharing workbook priced mengungkap nilai harga meskipun UI menyembunyikannya; jangan melakukannya.
- Jangan menggabungkan PR #1–#4 secara terpisah.
- Repo publik tidak boleh memuat data vendor internal, harga, nomor telepon, konfigurasi runtime, token, atau email nyata user.

## Test yang disiapkan
`node --test tests/armada-integration.test.cjs`

Tes ini memeriksa bahwa katalog dipublikasikan ke kedua workbook tanpa rate, mirror basic menghilangkan prices tanpa merusak original, pembaca non-rate diarahkan ke sumber basic, serta template integrasi terpasang.

Pengujian pada browser yang sudah deployment/UAT tetap wajib. Pernyataan lulus tes hanya boleh dibuat setelah command benar-benar dijalankan di checkout repo yang benar.
