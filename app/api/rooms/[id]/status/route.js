/* ===== API STATUS REAL-TIME RUANGAN ===== */

import pool from "@/lib/db";

export async function GET(request, { params }) {
  try {
    const { id } = await params;

    if (!/^\d+$/.test(String(id))) {
      return Response.json(
        { message: "ID ruangan tidak valid." },
        { status: 400 }
      );
    }

    /* ===== AMBIL WAKTU & HARI WITA ===== */

    const now = new Date();

    const waktuWITA = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Makassar",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(now);

    const hariWITA = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Makassar",
      weekday: "long",
    }).format(now);

    /* ===== CEK KAMERA LIVE (JIKA AKTIF) ===== */

    const occupancyResult = await pool.query(
      `
      SELECT
        people_count,
        (
          is_camera_active = TRUE
          AND updated_at >= NOW() - INTERVAL '30 seconds'
        ) AS camera_live
      FROM room_occupancy
      WHERE room_id = $1
      LIMIT 1;
      `,
      [id]
    );

    const isCameraLive = occupancyResult.rows[0]?.camera_live === true;
    const peopleCount = isCameraLive
      ? Number(occupancyResult.rows[0]?.people_count) || 0
      : null;

    /* ===== CARI JADWAL YANG SEDANG BERLANGSUNG ===== */

    const result = await pool.query(
      `
      SELECT
        schedules.id,
        schedules.nama_kegiatan,
        schedules.hari,
        schedules.mulai,
        schedules.selesai,
        rooms.nama AS nama_ruangan,
        buildings.nama AS nama_gedung
      FROM schedules
      JOIN rooms
        ON schedules.room_id = rooms.id
      JOIN buildings
        ON rooms.building_id = buildings.id
      WHERE rooms.id = $1
        AND schedules.hari = $2
        AND $3::time >= schedules.mulai
        AND $3::time < schedules.selesai;
      `,
      [id, hariWITA, waktuWITA]
    );

    const nextResult = await pool.query(
      `
      SELECT nama_kegiatan, mulai, selesai
      FROM schedules
      WHERE room_id = $1
        AND hari = $2
        AND mulai > $3::time
      ORDER BY mulai ASC
      LIMIT 1;
      `,
      [id, hariWITA, waktuWITA]
    );

    /* ===== PRIORITAS 1: DATA LIVE KAMERA AI (JIKA MENYALA) ===== */

    if (isCameraLive) {
      const occupied = peopleCount > 0;
      const currentSchedule = result.rows[0] || null;

      return Response.json({
        status: occupied ? "digunakan" : "tersedia",
        label: occupied ? "Sedang digunakan" : "Tersedia",
        waktu: waktuWITA,
        hari: hariWITA,
        camera_live: true,
        people_count: peopleCount,
        kegiatan: occupied
          ? currentSchedule?.nama_kegiatan || "Aktivitas di ruangan"
          : null,
        mulai: currentSchedule?.mulai || null,
        selesai: currentSchedule?.selesai || null,
        jadwal_berikutnya: nextResult.rows[0] || null,
      });
    }

    /* ===== PRIORITAS 2: FALLBACK JADWAL BIASA (SAAT KAMERA MATI) ===== */

    if (result.rows.length > 0) {
      return Response.json({
        status: "digunakan",
        label: "Sedang digunakan",
        waktu: waktuWITA,
        hari: hariWITA,
        camera_live: false,
        people_count: null,
        kegiatan: result.rows[0].nama_kegiatan,
        mulai: result.rows[0].mulai,
        selesai: result.rows[0].selesai,
        jadwal_berikutnya: nextResult.rows[0] || null,
      });
    }

    return Response.json({
      status: "tersedia",
      label: "Tersedia",
      waktu: waktuWITA,
      hari: hariWITA,
      camera_live: false,
      people_count: null,
      kegiatan: null,
      jadwal_berikutnya: nextResult.rows[0] || null,
    });
  } catch (error) {
    console.error("Room Status API Error:", error);

    return Response.json(
      {
        message: "Gagal mengecek status ruangan.",
      },
      {
        status: 500,
      }
    );
  }
}
