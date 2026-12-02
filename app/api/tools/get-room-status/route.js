/* ===== TOOL GET ROOM STATUS ===== */

import pool from "@/lib/db";

function getCurrentWita() {
  const now = new Date();
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Makassar",
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );

  return {
    hari: parts.weekday,
    jam: `${parts.hour.padStart(2, "0")}:${parts.minute.padStart(2, "0")}`,
  };
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const wita = getCurrentWita();

    const room = searchParams.get("room");
    const paramHari = searchParams.get("hari");
    const paramJam = searchParams.get("jam");

    const hari = paramHari || wita.hari;
    const jam = paramJam || wita.jam;
    const isCheckingToday =
      !paramHari || paramHari.toLowerCase() === wita.hari.toLowerCase();

    if (!room) {
      return Response.json(
        {
          success: false,
          message: "Parameter room harus diisi.",
        },
        { status: 400 }
      );
    }

    if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(jam)) {
      return Response.json(
        {
          success: false,
          message: "Format parameter jam harus HH:MM.",
        },
        { status: 400 }
      );
    }

    const roomResult = await pool.query(
      `
      SELECT
        r.id,
        r.nama,
        r.lantai,
        r.building_id,
        ro.people_count,
        (
          ro.is_camera_active = TRUE
          AND ro.updated_at >= NOW() - INTERVAL '30 seconds'
        ) AS camera_live
      FROM rooms r
      LEFT JOIN room_occupancy ro ON ro.room_id = r.id
      WHERE r.nama ILIKE $1
      ORDER BY r.id
      LIMIT 1;
      `,
      [`%${room}%`]
    );

    if (roomResult.rows.length === 0) {
      return Response.json({
        success: false,
        message: "Ruangan tidak ditemukan.",
      });
    }

    const roomRow = roomResult.rows[0];
    const roomData = {
      id: roomRow.id,
      nama: roomRow.nama,
      lantai: roomRow.lantai,
      building_id: roomRow.building_id,
    };

    const scheduleResult = await pool.query(
      `
      SELECT
        schedules.id,
        schedules.nama_kegiatan,
        schedules.hari,
        schedules.mulai,
        schedules.selesai
      FROM schedules
      WHERE schedules.room_id = $1
        AND LOWER(schedules.hari) = LOWER($2)
        AND $3::time >= schedules.mulai
        AND $3::time < schedules.selesai
      ORDER BY schedules.mulai ASC
      LIMIT 1;
      `,
      [roomData.id, hari, jam]
    );

    if (roomRow.camera_live === true && isCheckingToday && !paramJam) {
      const peopleCount = Number(roomRow.people_count) || 0;
      const occupied = peopleCount > 0;

      return Response.json({
        success: true,
        status: occupied ? "digunakan" : "kosong",
        camera_live: true,
        people_count: peopleCount,
        ruangan: roomData,
        jadwal: scheduleResult.rows[0] || null,
      });
    }

    if (scheduleResult.rows.length > 0) {
      return Response.json({
        success: true,
        status: "digunakan",
        camera_live: false,
        people_count: null,
        ruangan: roomData,
        jadwal: scheduleResult.rows[0],
      });
    }

    return Response.json({
      success: true,
      status: "kosong",
      camera_live: false,
      people_count: null,
      ruangan: roomData,
      jadwal: null,
    });
  } catch (error) {
    console.error("Get Room Status Error:", error);

    return Response.json(
      {
        success: false,
        message: "Gagal mengecek status ruangan.",
      },
      { status: 500 }
    );
  }
}
