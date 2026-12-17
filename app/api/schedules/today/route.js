import pool from "@/lib/db";
import { getSessionStudentId } from "@/lib/auth";

function getWitaParts() {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(now).map((part) => [part.type, part.value])
  );

  return {
    day: parts.weekday,
    time: `${parts.hour.padStart(2, "0")}:${parts.minute.padStart(2, "0")}:00`,
  };
}

export async function GET() {
  try {
    const studentId = await getSessionStudentId();

    if (!studentId) {
      return Response.json(
        {
          success: false,
          message: "Sesi login tidak ditemukan. Silakan login kembali.",
        },
        { status: 401 }
      );
    }

    const { day, time } = getWitaParts();

    const result = await pool.query(
      `
      SELECT
        schedules.id,
        schedules.nama_kegiatan,
        schedules.hari,
        schedules.mulai,
        schedules.selesai,
        rooms.id AS room_id,
        rooms.nama AS nama_ruangan,
        buildings.nama AS nama_gedung
      FROM schedules
      JOIN rooms ON rooms.id = schedules.room_id
      JOIN buildings ON buildings.id = rooms.building_id
      WHERE LOWER(schedules.hari) = LOWER($1)
      ORDER BY schedules.mulai;
      `,
      [day]
    );

    const schedules = result.rows.map((item) => {
      const start = String(item.mulai);
      const end = String(item.selesai);
      let status;

      if (time < start) {
        status = "akan_datang";
      } else if (time < end) {
        status = "sedang_berlangsung";
      } else {
        status = "selesai";
      }

      return {
        ...item,
        status,
        status_label:
          status === "akan_datang"
            ? "Akan datang"
            : status === "sedang_berlangsung"
              ? "Sedang berlangsung"
              : "Selesai",
      };
    });

    let nextSchedule = null;

    if (day === "Sabtu" || day === "Minggu") {
      nextSchedule = null;
    } else {
      nextSchedule =
        schedules.find((item) => item.status === "sedang_berlangsung") ||
        schedules.find((item) => item.status === "akan_datang") ||
        null;
    }

    return Response.json({
      success: true,
      day,
      time,
      schedules,
      next_schedule: nextSchedule,
    });
  } catch (error) {
    console.error("Today's Schedule Error:", error);

    return Response.json(
      { success: false, message: "Jadwal hari ini gagal dimuat." },
      { status: 500 }
    );
  }
}