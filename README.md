# TTS Pintar — Teka-Teki Silang

Dibuat oleh: **M. YARZUQ WILDANI**  
NIM: **0402231058**

## Fitur Utama
- **10 Soal Mendatar & 10 Soal Menurun** berpasangan pada setiap papan (nomor `1`–`10` masing-masing memiliki soal Mendatar dan Menurun).
- **8 Pilihan Tema × 3 Paket Soal (24 Papan)** dengan pengulangan kata minimal antar paket:
  1. Wawasan Nusantara & Budaya
  2. Teknologi & Dunia Digital
  3. Sains & Alam Semesta
  4. Kuliner & Pangan Nusantara
  5. Olahraga & Permainan
  6. Bahasa, Sastra & Seni
  7. Geografi & Sejarah Dunia
  8. Flora, Fauna & Lingkungan
- **Sistem Hint Berlapis**: Hint Huruf (`-1` Hint), Hint Kata (`-3` Hint), Bonus `+1` Hint untuk penyelesaian mandiri, serta penukaran skor / hint darurat.
- **Timer Hitungan Mundur 15 Menit** (`15:00` → `00:00`) dengan indikator peringatan, jeda (pause), dan modal waktu habis.
- **Pindah Soal Otomatis**: Setelah jawaban satu soal terisi benar, kursor otomatis berpindah ke soal berikutnya di awal kotak jawaban.
- **Alert Jawaban Salah**: Peringatan visual merah + modal alert saat kata lengkap yang diisi salah atau saat dicek.
- **Fitur Tambahan**: Cek Kata, Cek Semua, Cek Instan, Keyboard Layar QWERTY, Efek Audio (Web Audio API), Mode Gelap/Terang, dan Simpan Otomatis (`localStorage`).

## Deploy ke Vercel
Proyek ini merupakan situs statis murni (`index.html`, `css/`, `js/`):
1. Impor repository GitHub ini di dashboard Vercel.
2. Biarkan *Framework Preset* sebagai **Other** dan *Build Command* kosong.
3. Klik **Deploy**.
