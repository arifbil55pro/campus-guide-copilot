"""
NAVIPUS AIoT — Deteksi Okupansi Ruangan Real-Time (YOLO + Webcam/CCTV)
Ruangan Uji Coba: Lab Linus (room_id = 7)

Cara menghentikan kamera:
- Tekan tombol 'Q' pada jendela video kamera, ATAU
- Tekan Ctrl+C di terminal.
Saat dihentikan, script otomatis menonaktifkan status Live Camera di web.
"""

import os
import sys
import time
import threading
from pathlib import Path

# Simpan konfigurasi sementara YOLO di Drive D agar tidak memenuhi Drive C
BASE_DIR = Path(__file__).resolve().parent
os.environ.setdefault("YOLO_CONFIG_DIR", str(BASE_DIR / ".cache" / "ultralytics"))

import cv2
import requests
from dotenv import load_dotenv
from ultralytics import YOLO

# Muat konfigurasi dari iot-yolo/.env (dan fallback ke ../.env.local)
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env.local")

SERVER_URL = os.getenv("SERVER_URL", "http://localhost:3000/api/iot/occupancy").strip()
CAMERA_SECRET = os.getenv("CAMERA_DEVICE_SECRET", "").strip()
ROOM_ID = int(os.getenv("ROOM_ID", "7"))
ROOM_NAME = os.getenv("ROOM_NAME", "Lab Linus")
DEVICE_NAME = os.getenv("DEVICE_NAME", "CAM-LAB-LINUS")
CAMERA_SOURCE_RAW = os.getenv("CAMERA_SOURCE", "0").strip()
CONF_THRESHOLD = float(os.getenv("CONFIDENCE_THRESHOLD", "0.45"))
HEARTBEAT_SECONDS = float(os.getenv("HEARTBEAT_SECONDS", "5"))
MODEL_NAME = os.getenv("YOLO_MODEL", "yolov8n.pt")

CAMERA_SOURCE = int(CAMERA_SOURCE_RAW) if CAMERA_SOURCE_RAW.isdigit() else CAMERA_SOURCE_RAW

if not CAMERA_SECRET:
    print("[ERROR] CAMERA_DEVICE_SECRET belum diatur di file .env!")
    sys.exit(1)

sync_state = {
    "status_text": "Menunggu sinkronisasi...",
    "ok": False,
    "in_flight": False,
}
sync_lock = threading.Lock()


def send_occupancy_async(people_count: int):
    """Kirim jumlah orang ke server di background agar video webcam tidak patah-patah."""
    with sync_lock:
        if sync_state["in_flight"]:
            return
        sync_state["in_flight"] = True

    def _worker():
        try:
            resp = requests.post(
                SERVER_URL,
                headers={
                    "Content-Type": "application/json",
                    "x-camera-secret": CAMERA_SECRET,
                },
                json={
                    "room_id": ROOM_ID,
                    "people_count": people_count,
                    "camera_active": True,
                    "device_name": DEVICE_NAME,
                },
                timeout=5,
            )
            with sync_lock:
                if resp.status_code == 200:
                    sync_state["ok"] = True
                    sync_state["status_text"] = f"Terkirim ({people_count} org)"
                else:
                    sync_state["ok"] = False
                    sync_state["status_text"] = f"HTTP {resp.status_code}"
        except requests.RequestException:
            with sync_lock:
                sync_state["ok"] = False
                sync_state["status_text"] = "Server belum terjangkau"
        finally:
            with sync_lock:
                sync_state["in_flight"] = False

    threading.Thread(target=_worker, daemon=True).start()


def send_offline_signal():
    """Matikan fitur Live Camera di web saat kamera laptop ditutup."""
    print("\n[INFO] Menonaktifkan status Live Camera di server...")
    try:
        resp = requests.post(
            SERVER_URL,
            headers={
                "Content-Type": "application/json",
                "x-camera-secret": CAMERA_SECRET,
            },
            json={
                "room_id": ROOM_ID,
                "people_count": 0,
                "camera_active": False,
                "device_name": DEVICE_NAME,
            },
            timeout=5,
        )
        if resp.status_code == 200:
            print("[OK] Fitur Live Camera di web berhasil dinonaktifkan (kembali ke jadwal biasa).")
        else:
            print(f"[WARN] Server merespons HTTP {resp.status_code}: {resp.text}")
    except requests.RequestException as exc:
        print(f"[WARN] Tidak dapat menghubungi server ({exc}).")
        print("       Tenang, web otomatis menonaktifkan kamera dalam 30 detik.")


def open_camera(source):
    """Buka webcam laptop (pakai DirectShow di Windows agar cepat terbuka)."""
    if isinstance(source, int) and sys.platform.startswith("win"):
        cap = cv2.VideoCapture(source, cv2.CAP_DSHOW)
        if cap.isOpened():
            return cap
    return cv2.VideoCapture(source)


def main():
    print("====================================================")
    print(f" NAVIPUS AIoT Room Detector — {ROOM_NAME} (ID: {ROOM_ID})")
    print(f" Target Server : {SERVER_URL}")
    print(" Tekan 'Q' di jendela kamera atau Ctrl+C untuk berhenti")
    print("====================================================")

    print(f"[INFO] Memuat model YOLO ({MODEL_NAME})...")
    model = YOLO(MODEL_NAME)

    print(f"[INFO] Membuka kamera ({CAMERA_SOURCE})...")
    cap = open_camera(CAMERA_SOURCE)
    if not cap.isOpened():
        print("[ERROR] Kamera tidak dapat dibuka! Pastikan webcam tidak sedang dipakai aplikasi lain.")
        sys.exit(1)

    window_title = f"NAVIPUS AIoT - {ROOM_NAME} (Tekan Q untuk Keluar)"
    last_sent_time = 0.0
    last_sent_count = -1

    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                print("[WARN] Gagal membaca frame dari kamera.")
                break

            # Deteksi khusus manusia: class 0 = person pada dataset COCO
            results = model.predict(
                frame,
                classes=[0],
                conf=CONF_THRESHOLD,
                verbose=False,
            )

            boxes = results[0].boxes
            people_count = len(boxes) if boxes is not None else 0

            # Gambar kotak deteksi pada setiap orang
            if boxes is not None:
                for box in boxes:
                    x1, y1, x2, y2 = map(int, box.xyxy[0])
                    conf = float(box.conf[0])
                    cv2.rectangle(frame, (x1, y1), (x2, y2), (34, 197, 94), 2)
                    cv2.putText(
                        frame,
                        f"Orang {conf:.0%}",
                        (x1, max(y1 - 8, 20)),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.55,
                        (34, 197, 94),
                        2,
                    )

            # Kirim ke server saat jumlah orang berubah (jeda min 1.5 dtk) atau tiap HEARTBEAT_SECONDS
            now = time.time()
            count_changed = people_count != last_sent_count and (now - last_sent_time) >= 1.5
            heartbeat_due = (now - last_sent_time) >= HEARTBEAT_SECONDS

            if count_changed or heartbeat_due:
                send_occupancy_async(people_count)
                last_sent_count = people_count
                last_sent_time = now

            # Gambar panel header informasi di bagian atas video
            h, w, _ = frame.shape
            overlay = frame.copy()
            cv2.rectangle(overlay, (0, 0), (w, 78), (15, 23, 42), -1)
            cv2.addWeighted(overlay, 0.78, frame, 0.22, 0, frame)

            status_ruang = "SEDANG DIGUNAKAN" if people_count > 0 else "TERSEDIA (KOSONG)"
            warna_status = (80, 80, 255) if people_count > 0 else (120, 220, 120)

            cv2.putText(
                frame,
                f"NAVIPUS AIoT | {ROOM_NAME} | Terdeteksi: {people_count} Orang",
                (14, 28),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.65,
                (255, 255, 255),
                2,
            )

            with sync_lock:
                sync_info = sync_state["status_text"]

            cv2.putText(
                frame,
                f"Status: {status_ruang}  |  Server: {sync_info}  |  [Q] Keluar",
                (14, 58),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                warna_status,
                1,
            )

            cv2.imshow(window_title, frame)

            key = cv2.waitKey(1) & 0xFF
            if key in (ord("q"), ord("Q"), 27):
                break

            # Cek jika jendela ditutup dengan klik tombol X
            if cv2.getWindowProperty(window_title, cv2.WND_PROP_VISIBLE) < 1:
                break

    except KeyboardInterrupt:
        print("\n[INFO] Dihentikan dengan Ctrl+C.")
    finally:
        cap.release()
        cv2.destroyAllWindows()
        send_offline_signal()


if __name__ == "__main__":
    main()
