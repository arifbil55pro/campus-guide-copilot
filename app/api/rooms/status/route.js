import pool from "@/lib/db";

function getWitaStatus() {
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
    day: parts.weekday,
    time: `${parts.hour.padStart(2, "0")}:${parts.minute.padStart(2, "0")}:00`,
  };
}

export async function GET() {
  try {
    const { day, time } = getWitaStatus();

    const rooms = await pool.query(`
      SELECT
        rooms.id,
        rooms.nama AS nama_ruangan,
        rooms.lantai,
        buildings.nama AS nama_gedung,
        ro.people_count,
        (
          ro.is_camera_active = TRUE
          AND ro.updated_at >= NOW() - INTERVAL '30 seconds'
        ) AS camera_live
      FROM rooms
      JOIN buildings ON buildings.id = rooms.building_id
      LEFT JOIN room_occupancy ro ON ro.room_id = rooms.id
      ORDER BY rooms.id;
    `);

    const schedules = await pool.query(
      `
      SELECT
        schedules.room_id,
        schedules.nama_kegiatan,
        schedules.mulai,
        schedules.selesai
      FROM schedules
      WHERE LOWER(schedules.hari) = LOWER($1);
      `,
      [day]
    );

    const scheduleByRoom = new Map();

    for (const schedule of schedules.rows) {
      if (!scheduleByRoom.has(schedule.room_id)) {
        scheduleByRoom.set(schedule.room_id, []);
      }
      scheduleByRoom.get(schedule.room_id).push(schedule);
    }

    const result = rooms.rows.map((room) => {
      const roomSchedules = scheduleByRoom.get(room.id) || [];
      const current = roomSchedules.find(
        (item) =>
          time >= String(item.mulai) && time < String(item.selesai)
      );
      const next = roomSchedules.find((item) => time < String(item.mulai));
      const isCameraLive = room.camera_live === true;
      const peopleCount = isCameraLive ? Number(room.people_count) || 0 : null;

      if (isCameraLive) {
        const occupied = peopleCount > 0;

        return {
          id: room.id,
          nama_ruangan: room.nama_ruangan,
          lantai: room.lantai,
          nama_gedung: room.nama_gedung,
          status: occupied ? "digunakan" : "tersedia",
          label: occupied ? "Sedang digunakan" : "Tersedia",
          camera_live: true,
          people_count: peopleCount,
          kegiatan: occupied
            ? current?.nama_kegiatan || "Aktivitas di ruangan"
            : null,
          mulai: current?.mulai || null,
          selesai: current?.selesai || null,
          jadwal_berikutnya: next
            ? {
                kegiatan: next.nama_kegiatan,
                mulai: next.mulai,
                selesai: next.selesai,
              }
            : null,
        };
      }

      return {
        id: room.id,
        nama_ruangan: room.nama_ruangan,
        lantai: room.lantai,
        nama_gedung: room.nama_gedung,
        status: current ? "digunakan" : "tersedia",
        label: current ? "Sedang digunakan" : "Tersedia",
        camera_live: false,
        people_count: null,
        kegiatan: current?.nama_kegiatan || null,
        mulai: current?.mulai || null,
        selesai: current?.selesai || null,
        jadwal_berikutnya: next
          ? {
              kegiatan: next.nama_kegiatan,
              mulai: next.mulai,
              selesai: next.selesai,
            }
          : null,
      };
    });

    return Response.json({
      success: true,
      day,
      time,
      rooms: result,
    });
  } catch (error) {
    console.error("Room Statuses Error:", error);

    return Response.json(
      { success: false, message: "Status ruangan gagal dimuat." },
      { status: 500 }
    );
  }
}
