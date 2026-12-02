import nextEnv from "@next/env";
import { Pool } from "pg";
import fs from "node:fs";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const connectionString =
  process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL_POOLED atau DATABASE_URL belum dikonfigurasi.");
}

const pool = new Pool({ connectionString, max: 1 });

try {
  await pool.query("BEGIN");

  await pool.query(`
    CREATE TABLE IF NOT EXISTS room_occupancy (
      room_id INTEGER PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
      people_count INTEGER NOT NULL DEFAULT 0 CHECK (people_count >= 0),
      is_occupied BOOLEAN NOT NULL DEFAULT FALSE,
      is_camera_active BOOLEAN NOT NULL DEFAULT FALSE,
      device_name VARCHAR(64),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query("COMMIT");
  console.log("Tabel room_occupancy berhasil dibuat di Neon.");

  // Perbarui schema.sql agar tetap sinkron
  const tablesRes = await pool.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name;
  `);

  let sqlOutput = "-- Skema Database Campus Guide Copilot (Updated)\n\n";

  for (const row of tablesRes.rows) {
    const tableName = row.table_name;
    const colRes = await pool.query(
      `
      SELECT column_name, data_type, character_maximum_length, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1
      ORDER BY ordinal_position;
    `,
      [tableName]
    );

    const pkRes = await pool.query(
      `
      SELECT kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
      WHERE tc.table_schema = 'public' AND tc.table_name = $1 AND tc.constraint_type = 'PRIMARY KEY';
    `,
      [tableName]
    );
    const pks = pkRes.rows.map((r) => r.column_name);

    const fkRes = await pool.query(
      `
      SELECT
        kcu.column_name,
        ccu.table_name AS foreign_table_name,
        ccu.column_name AS foreign_column_name
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
      WHERE tc.table_schema = 'public' AND tc.table_name = $1 AND tc.constraint_type = 'FOREIGN KEY';
    `,
      [tableName]
    );

    sqlOutput += `CREATE TABLE ${tableName} (\n`;
    const colDefs = [];
    for (const col of colRes.rows) {
      let typeStr = col.data_type;
      if (col.character_maximum_length) {
        typeStr += `(${col.character_maximum_length})`;
      }
      let def = `  ${col.column_name} ${typeStr.toUpperCase()}`;
      if (pks.includes(col.column_name)) {
        def += " PRIMARY KEY";
      }
      if (col.is_nullable === "NO" && !pks.includes(col.column_name)) {
        def += " NOT NULL";
      }
      colDefs.push(def);
    }

    for (const fk of fkRes.rows) {
      colDefs.push(
        `  FOREIGN KEY (${fk.column_name}) REFERENCES ${fk.foreign_table_name}(${fk.foreign_column_name})`
      );
    }

    sqlOutput += colDefs.join(",\n");
    sqlOutput += `\n);\n\n`;
  }

  fs.writeFileSync("schema.sql", sqlOutput, "utf-8");
  console.log("schema.sql berhasil diperbarui.");
} catch (error) {
  await pool.query("ROLLBACK").catch(() => {});
  throw error;
} finally {
  await pool.end();
}
