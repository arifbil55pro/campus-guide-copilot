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
        buildings.nama AS nama_gedung
      FROM rooms
      JOIN buildings ON buildings.id = rooms.building_id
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

      return {
        ...room,
        status: current ? "digunakan" : "tersedia",
        label: current ? "Sedang digunakan" : "Tersedia",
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
