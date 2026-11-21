import nextEnv from "@next/env";
import { Pool } from "pg";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const connectionString =
  process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL_POOLED atau DATABASE_URL belum dikonfigurasi.");
}

const pool = new Pool({ connectionString, max: 1 });

async function main() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const buildingResult = await client.query(
      `
      SELECT id
      FROM buildings
      WHERE LOWER(nama) = LOWER($1::varchar)
      ORDER BY id
      LIMIT 1;
      `,
      ["Gedung Teknik Informatika"]
    );

    let buildingId;

    if (buildingResult.rows.length > 0) {
      buildingId = buildingResult.rows[0].id;
    } else {
      const insertedBuilding = await client.query(
        "INSERT INTO buildings (nama) VALUES ($1) RETURNING id",
        ["Gedung Teknik Informatika"]
      );
      buildingId = insertedBuilding.rows[0].id;
    }

    const roomNames = [
      "Lab Linus",
      "Lab Arnold",
      "Bill Gate",
      "Alkawarizmi",
      "Kenneth Thompson",
      "Al Biruni",
      "Steve Jobs",
      "Al Jazari",
      "Python",
      "Ruang Dosen TRKJ",
      "Ruang Dosen TI",
      "Perpustakaan",
      "Aula",
    ];

    const rooms = {};

    for (let index = 0; index < roomNames.length; index += 1) {
      const name = roomNames[index];
      const floor =
        index < 7 ? "3" : index < 11 ? "2" : "1";

      const result = await client.query(
        `
        INSERT INTO rooms (nama, lantai, building_id)
        SELECT $1::varchar, $2::varchar, $3::integer
        WHERE NOT EXISTS (
          SELECT 1
          FROM rooms
          WHERE LOWER(nama) = LOWER($1::varchar)
            AND building_id = $3::integer
        )
        RETURNING id;
        `,
        [name, floor, buildingId]
      );

      let roomId;
      if (result.rows.length > 0) {
        roomId = result.rows[0].id;
      } else {
        const existingRoom = await client.query(
          "SELECT id FROM rooms WHERE LOWER(nama) = LOWER($1::varchar) AND building_id = $2::integer LIMIT 1",
          [name, buildingId]
        );
        roomId = existingRoom.rows[0].id;
      }

      rooms[name] = roomId;
    }

    const schedules = [
      ["Pemrograman Dasar", "Lab Linus", "Senin", "08:00", "12:00"],
      ["Jaringan Komputer Dasar", "Lab Arnold", "Senin", "13:00", "16:00"],
      ["Sistem Digital", "Bill Gate", "Selasa", "08:00", "12:00"],
      ["Pemrograman Web", "Lab Linus", "Selasa", "13:00", "16:00"],
      ["Basis Data", "Al Biruni", "Rabu", "08:00", "12:00"],
      ["Jaringan Komputer Lanjut", "Lab Arnold", "Rabu", "13:00", "16:00"],
      ["IoT Dasar", "Kenneth Thompson", "Kamis", "08:00", "12:00"],
      ["Sistem Operasi", "Bill Gate", "Kamis", "13:00", "16:00"],
      ["Praktikum Pemrograman", "Lab Linus", "Jumat", "08:00", "12:00"],
    ];

    await client.query("DELETE FROM schedules");

    for (const [name, roomName, day, start, end] of schedules) {
      await client.query(
        `
        INSERT INTO schedules (nama_kegiatan, room_id, hari, mulai, selesai)
        VALUES ($1, $2, $3, $4::time, $5::time);
        `,
        [name, rooms[roomName], day, start, end]
      );
    }

    await client.query("COMMIT");
    console.log(`Berhasil membuat 13 ruangan dan ${schedules.length} jadwal dummy.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
