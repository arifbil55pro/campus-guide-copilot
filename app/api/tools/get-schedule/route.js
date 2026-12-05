/* ===== TOOL GET SCHEDULE ===== */

import pool from "@/lib/db";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawHari = (searchParams.get("hari") || "").trim();
    const isAllDays =
      !rawHari ||
      /^(semua|all|semester|minggu|senin\s*-\s*jumat|senin\s+sampai\s+jumat)$/i.test(
        rawHari
      );

    if (isAllDays) {
      const allResult = await pool.query(`
        SELECT
          schedules.id,
          schedules.nama_kegiatan,
          rooms.nama AS ruangan,
          buildings.nama AS gedung,
          schedules.hari,
          schedules.mulai,
          schedules.selesai
        FROM schedules
        JOIN rooms ON schedules.room_id = rooms.id
        JOIN buildings ON rooms.building_id = buildings.id
        ORDER BY
          CASE LOWER(schedules.hari)
            WHEN 'senin' THEN 1
            WHEN 'selasa' THEN 2
            WHEN 'rabu' THEN 3
            WHEN 'kamis' THEN 4
            WHEN 'jumat' THEN 5
            WHEN 'sabtu' THEN 6
            WHEN 'minggu' THEN 7
            ELSE 8
          END,
          schedules.mulai ASC;
      `);

      return Response.json({
        success: true,
        hari: "Senin - Jumat",
        jumlah: allResult.rows.length,
        data: allResult.rows,
      });
    }

    const result = await pool.query(
      `
      SELECT
        schedules.id,
        schedules.nama_kegiatan,
        rooms.nama AS ruangan,
        buildings.nama AS gedung,
        schedules.hari,
        schedules.mulai,
        schedules.selesai
      FROM schedules
      JOIN rooms
        ON schedules.room_id = rooms.id
      JOIN buildings
        ON rooms.building_id = buildings.id
      WHERE LOWER(schedules.hari) = LOWER($1)
      ORDER BY schedules.mulai ASC;
      `,
      [rawHari]
    );

    if (result.rows.length === 0) {
      return Response.json({
        success: false,
        message: `Tidak ada jadwal pada hari ${rawHari}.`,
        data: [],
      });
    }

    return Response.json({
      success: true,
      hari: rawHari,
      jumlah: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get Schedule Error:", error);

    return Response.json(
      {
        success: false,
        message: "Gagal mengambil data jadwal.",
      },
      { status: 500 }
    );
  }
}
