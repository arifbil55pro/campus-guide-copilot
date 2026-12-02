# NAVIPUS AIoT — Kamera Deteksi Ruangan (YOLOv8)

Program pendeteksi jumlah orang secara real-time menggunakan **YOLOv8 Nano** + **Webcam Laptop** untuk ruangan percontohan **Lab Linus (`room_id = 7`)**.

## Cara Menjalankan (Pertama Kali)

Buka terminal baru, masuk ke folder `iot-yolo`, lalu install library Python-nya:

```powershell
cd iot-yolo
pip install -r requirements.txt
```

## Cara Menyalakan Kamera Deteksi

1. Pastikan web Next.js sedang berjalan (`npm run dev` di root project) — atau ubah `SERVER_URL` di `iot-yolo/.env` ke URL Vercel Anda jika ingin langsung ke web online.
2. Jalankan perintah berikut di dalam folder `iot-yolo`:

```powershell
python detector.py
```

*(Saat pertama kali dijalankan, YOLO akan mengunduh file ringan `yolov8n.pt` sekitar ~6 MB secara otomatis).*

## Cara Mematikan Kamera

* Tekan huruf **`Q`** pada jendela kamera, **ATAU** klik tombol silang **`X`** di jendela kamera, **ATAU** tekan **`Ctrl + C`** di terminal.
* Begitu dimatikan, script otomatis memberi tahu server agar fitur **Live AI Camera** untuk Lab Linus dinonaktifkan dan tampilan web kembali menggunakan jadwal kuliah biasa.
* Jika laptop mati mendadak / internet putus, web juga otomatis mematikan status Live Camera setelah **30 detik** tanpa kabar.

## Mengganti ke Web Online (Vercel) atau CCTV Kampus

Edit file `iot-yolo/.env`:
* **Ke Vercel:** ubah `SERVER_URL=https://nama-project.vercel.app/api/iot/occupancy` dan pastikan variabel `CAMERA_DEVICE_SECRET` sudah ditambahkan di menu *Environment Variables* Vercel.
* **Ke CCTV Kampus:** ubah `CAMERA_SOURCE=rtsp://username:password@ip-cctv:554/stream`.
