/* ===== TOOL GET ROOM STATUS ===== */

import pool from "@/lib/db";
import { findCampusRoom, getWitaDateTime } from "@/lib/campus-search";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const wita = getWitaDateTime();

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

    const matchedRoom = await findCampusRoom(pool, room);

    if (!matchedRoom) {
      return Response.json({
        success: false,
        message: "Ruangan tidak ditemukan.",
      });
    }

    const occResult = await pool.query(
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
      [matchedRoom.id]
    );

    const isCameraLive = occResult.rows[0]?.camera_live === true;
    const peopleCount = isCameraLive
      ? Number(occResult.rows[0]?.people_count) || 0
      : null;

    const roomData = {
      id: matchedRoom.id,
      nama: matchedRoom.nama_ruangan,
      lantai: matchedRoom.lantai,
      gedung: matchedRoom.nama_gedung,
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

    if (isCameraLive && isCheckingToday && !paramJam) {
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
