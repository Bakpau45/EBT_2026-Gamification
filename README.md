# EBT Quest - Paket awal Supabase + GitHub (Tahap 1)

Paket ini menyiapkan **pondasi**: database Supabase yang aman, situs di GitHub Pages, penjaga agar Supabase gratis tidak dijeda, dan halaman uji untuk memastikan semuanya tersambung.

**Penting:** aplikasi utama (`docs/index.html`) di paket ini **masih prototipe lokal** (datanya hanya di browser, belum memakai Supabase). Menyambungkannya ke Supabase adalah Tahap 2 (lihat bagian paling bawah). Jangan memakai `docs/index.html` untuk acara sebenarnya, dan password Host di dalamnya hanya untuk prototipe.

## Isi paket

```
ebt-quest/
├── README.md                          <- file ini
├── supabase/
│   └── 01_foundation.sql              <- tabel, aturan akses (RLS), fungsi, realtime
├── .github/workflows/
│   └── keep-alive.yml                 <- tiap 6 jam "menyentuh" Supabase
└── docs/                              <- folder yang tampil di GitHub Pages
    ├── index.html                     <- prototipe lokal (sementara)
    ├── config.js                      <- tempat mengisi URL dan kunci publik Supabase
    ├── setup-check.html               <- halaman uji pengaturan
    └── .nojekyll
```

## A. Siapkan Supabase

1. Daftar atau masuk di supabase.com, lalu **New project**. Pilih paket **Free**, region terdekat (misalnya Singapore), dan catat password database di tempat aman.
2. **Matikan konfirmasi email.** Buka *Authentication > Sign In / Providers > Email* (nama menu bisa sedikit berbeda, kadang *Authentication > Providers*), matikan **Confirm email**, lalu simpan. Login pemain memakai email buatan sehingga tidak ada email yang bisa dikonfirmasi.
3. **Jalankan SQL.** Buka *SQL Editor > New query*, tempel seluruh isi `supabase/01_foundation.sql`, tekan **Run**. Aman diulang bila ragu.
4. **Buat akun Host.** Buka *Authentication > Users > Add user > Create new user*. Isi email dan password Anda sendiri, centang **Auto Confirm User**. Lalu di *SQL Editor* jalankan (ganti emailnya):

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"host"}'::jsonb
   where email = 'EMAIL-HOST-ANDA';
   ```
   Bila Host sudah sempat login, keluar lalu login ulang agar perannya terbaca.
5. **Ambil URL dan kunci publik.** Buka *Project Settings > API* (atau *Data API / API Keys*). Catat **Project URL** dan kunci **anon** (diawali `eyJ...`) atau **publishable** (diawali `sb_publishable_...`). Keduanya publik dan boleh dipasang di situs.
6. **Jangan pernah** memasukkan kunci rahasia (`service_role` atau `secret`) ke GitHub, ke `config.js`, atau ke chat.
7. (Disarankan) Buka *Authentication > Rate Limits*. Setahu saya batas bawaan untuk pendaftaran dan login sekitar 30 permintaan per 5 menit per alamat IP. Bila 100 peserta mendaftar dari Wi-Fi villa yang sama, sebagian bisa tertahan. Naikkan batasnya bila dasbor mengizinkan di paket gratis (saya belum memastikannya). Cara lain: minta peserta mendaftar sebelum acara dari tempat masing-masing, atau pakai data seluler.

## B. Siapkan GitHub

1. Buat repositori baru, misalnya `ebt-quest`. Pilih **Public** agar GitHub Pages gratis (menurut dokumentasi GitHub, Pages untuk repositori privat memerlukan paket berbayar; GitHub Student Pack biasanya memberi GitHub Pro).
2. Unggah seluruh isi paket ini ke repositori (di web: *Add file > Upload files*, seret semua folder, termasuk folder tersembunyi `.github`; atau pakai Git). Pastikan `.github/workflows/keep-alive.yml` ikut terunggah.
3. Edit `docs/config.js`: isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` dengan nilai langkah A5, lalu **Commit**.
4. Buka *Settings > Pages*. Pada **Build and deployment**, pilih *Source: Deploy from a branch*, *Branch: main*, folder **/docs**, lalu **Save**. Tunggu 1 sampai 2 menit. Alamat situs: `https://NAMA-GITHUB-ANDA.github.io/ebt-quest/`.
5. Buka *Settings > Secrets and variables > Actions > New repository secret*. Buat dua secret dengan **nama persis** berikut:
   - `SUPABASE_URL`: isi dengan Project URL.
   - `SUPABASE_ANON_KEY`: isi dengan kunci publik (anon atau publishable).
6. Buka tab **Actions**, pilih **Keep Supabase alive**, tekan **Run workflow**. Bila sudah hijau, penjaga bekerja dan akan berjalan sendiri tiap 6 jam. Bila merah, buka lognya (biasanya secret salah ketik atau SQL belum dijalankan).
7. Pastikan notifikasi kegagalan Actions aktif di *GitHub > Settings > Notifications* agar Anda tahu bila penjaga gagal.

## C. Uji semuanya

Buka `https://NAMA-GITHUB-ANDA.github.io/ebt-quest/setup-check.html`:

- Bagian atas otomatis memeriksa: config terisi, database tersambung, tabel bisa dibaca, realtime tersambung.
- Tombol **Jalankan uji pemain** membuat pemain `zz-uji-xxxx`, memeriksa aturan keamanan (tidak bisa membaca data pribadi orang lain, tidak bisa menaikkan skor sendiri), login ulang, lalu menghapus pemain uji.
- Isi email dan password Host lalu tekan **Uji login Host** untuk memastikan akun Host dikenali.

Semua baris harus berawalan **OK**.

## D. Jaga Supabase tetap aktif

- Proyek gratis dijeda bila tidak aktif sekitar seminggu. `keep-alive.yml` menulis cap waktu ke database tiap 6 jam, jauh lebih sering dari batas itu.
- Alat ini **tidak bisa membangunkan** proyek yang sudah terlanjur dijeda. Bila itu terjadi, buka dasbor Supabase lalu tekan **Restore project**.
- GitHub menonaktifkan jadwal di repositori publik bila tidak ada aktivitas sama sekali selama 60 hari. Bila itu terjadi, buka tab Actions dan aktifkan kembali.
- Satu atau dua hari sebelum acara: buka dasbor, pastikan status proyek **Active**, lalu jalankan `setup-check.html` lagi.

## E. Bila ada masalah

| Gejala | Kemungkinan penyebab dan solusi |
|---|---|
| "config.js belum terisi" | Nilai `ISI-DENGAN-...` belum diganti, atau perubahan belum di-commit. Tunggu 1 sampai 2 menit setelah commit. |
| "Terhubung ke database" gagal | `01_foundation.sql` belum dijalankan, atau URL atau kunci salah salin. |
| Daftar akun gagal: "email invalid" | Supabase menolak domain email buatan. Ganti `EMAIL_DOMAIN` di `config.js` (coba domain lain yang valid, termasuk domain milik Anda sendiri), lalu uji ulang. |
| Daftar akun: "belum ada sesi" | "Confirm email" masih aktif (langkah A2). |
| Galat 429 atau "rate limit" | Terlalu banyak pendaftaran atau login dari satu IP dalam waktu singkat (langkah A7). |
| Host tidak dikenali | Perintah SQL langkah A4 belum dijalankan, emailnya beda, atau perlu login ulang. |
| Workflow merah | Buka lognya. Periksa nama secret dan apakah proyek sedang dijeda. |
| Realtime gagal | Tunggu sebentar lalu coba lagi. Pastikan SQL dijalankan sampai selesai (bagian 6 memasang realtime). |

## F. Catatan keamanan

- Kunci publik (anon atau publishable) memang boleh terlihat. Yang melindungi data adalah **aturan akses (RLS)** di `01_foundation.sql`, dan aturan itu sudah saya uji di Postgres lokal dengan peniru Supabase (bukan Supabase asli).
- Password pemain disimpan Supabase dalam bentuk terenkripsi (hash), tidak seperti prototipe lokal.
- Nama asli peserta disimpan di server Supabase milik Anda. Beritahu peserta soal ini, dan hapus datanya setelah acara selesai (tabel `player_private` lewat Table Editor, atau hapus pemain lewat fungsi `host_delete_player`).
- Jangan membagikan email dan password Host di grup obrolan umum.

## G. Tahap berikutnya (belum ada di paket ini)

1. **Tahap 2:** menyambungkan aplikasi ke Supabase: daftar (dengan karakter), login nama player, peringkat, profil, notifikasi, dan login Host lewat tombol "cheat".
2. **Tahap 3:** game dan quiz (jawaban dinilai di server, kunci jawaban disembunyikan, timer berbasis waktu server).
3. **Tahap 4:** tim, grup, party, My Vocab, dan riwayat quest.
4. **Tahap 5:** PWA (pasang di layar utama) dan notifikasi dorong.
