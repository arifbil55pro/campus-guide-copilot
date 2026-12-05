/* ===== HELPER PENCARIAN PINTAR & WAKTU WITA ===== */

const FILLER_WORDS = new Set([
  "di",
  "ke",
  "dari",
  "mana",
  "dimana",
  "letak",
  "lokasi",
  "tempat",
  "posisi",
  "gedung",
  "ruang",
  "ruangan",
  "kelas",
  "kampus",
  "politala",
]);

const ALIAS_RULES = [
  {
    pattern: /(?:\bgedung\s+)?\bgti\b/gi,
    replacement: "Gedung Teknik Informatika",
  },
  {
    pattern: /\bgedung\s+(?:jurusan\s+)?(?:teknik\s+)?informatika\b/gi,
    replacement: "Gedung Teknik Informatika",
  },
  { pattern: /\bgedung\s+ti\b/gi, replacement: "Gedung Teknik Informatika" },
  {
    pattern: /(?:\bgedung\s+)?\bgkt\b/gi,
    replacement: "Gedung Kuliah Terpadu",
  },
  { pattern: /\bgedung\s+terpadu\b/gi, replacement: "Gedung Kuliah Terpadu" },
  { pattern: /\bbill\s*gates?\b/gi, replacement: "Bill Gate" },
  { pattern: /\bal[\s-]*kh?awarizmi\b/gi, replacement: "Alkawarizmi" },
  { pattern: /\b(?:al[\s-]*jazari|lajazari)\b/gi, replacement: "Al Jazari" },
  { pattern: /\bal[\s-]*biruni\b/gi, replacement: "Al Biruni" },
  { pattern: /\bsteve\s*jobs?\b/gi, replacement: "Steve Jobs" },
  { pattern: /\bpyth?on\b/gi, replacement: "Python" },
  {
    pattern: /\bkenn?e?th(?:\s+thompson)?\b/gi,
    replacement: "Kenneth Thompson",
  },
  { pattern: /(?:\blab\s+)?\blinux\b/gi, replacement: "Lab Linus" },
  { pattern: /\bperpus\b/gi, replacement: "Perpustakaan" },
  { pattern: /\bgerbang\b/gi, replacement: "Gerbang Utama" },
];

export function normalizeCampusQuery(rawInput = "") {
  let text = String(rawInput).trim();
  if (!text) return "";

  for (const rule of ALIAS_RULES) {
    text = text.replace(rule.pattern, rule.replacement);
  }

  return text.replace(/\s+/g, " ").trim();
}

export function extractKeywords(rawInput = "") {
  const normalized = normalizeCampusQuery(rawInput)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ");

  const tokens = normalized
    .split(/\s+/)
    .filter((word) => word.length >= 2 && !FILLER_WORDS.has(word));

  return tokens;
}

export function getWitaDateTime() {
  const now = new Date();
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Makassar",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );

  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const besok = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    weekday: "long",
  }).format(tomorrow);

  return {
    hari: parts.weekday,
    besok,
    jam: `${parts.hour.padStart(2, "0")}:${parts.minute.padStart(2, "0")}`,
    tanggalLengkap: `${parts.weekday}, ${parts.day} ${parts.month} ${parts.year}`,
  };
}

export async function findCampusLocation(pool, rawNama) {
  const normalized = normalizeCampusQuery(rawNama);
  if (!normalized) return null;

  const direct = await pool.query(
    `
    SELECT id, nama, tipe, deskripsi_lokasi
    FROM locations
    WHERE nama ILIKE $1
    ORDER BY id
    LIMIT 1;
    `,
    [`%${normalized}%`]
  );

  if (direct.rows.length > 0) {
    return direct.rows[0];
  }

  const keywords = extractKeywords(rawNama);
  if (keywords.length > 0) {
    const conditions = keywords.map((_, idx) => `nama ILIKE $${idx + 1}`);
    const values = keywords.map((kw) => `%${kw}%`);

    const allMatch = await pool.query(
      `
      SELECT id, nama, tipe, deskripsi_lokasi
      FROM locations
      WHERE ${conditions.join(" AND ")}
      ORDER BY id
      LIMIT 1;
      `,
      values
    );

    if (allMatch.rows.length > 0) {
      return allMatch.rows[0];
    }
  }

  return null;
}

export async function findCampusRoom(pool, rawNama) {
  const normalized = normalizeCampusQuery(rawNama);
  if (!normalized) return null;

  const stripped = normalized
    .replace(/^(?:ruangan|ruang)\s+(?!dosen\b)/i, "")
    .trim();

  const candidates = stripped !== normalized ? [normalized, stripped] : [normalized];

  for (const candidate of candidates) {
    const direct = await pool.query(
      `
      SELECT
        rooms.id,
        rooms.nama AS nama_ruangan,
        rooms.lantai,
        rooms.building_id,
        buildings.nama AS nama_gedung
      FROM rooms
      JOIN buildings ON rooms.building_id = buildings.id
      WHERE rooms.nama ILIKE $1
      ORDER BY rooms.id
      LIMIT 1;
      `,
      [`%${candidate}%`]
    );

    if (direct.rows.length > 0) {
      return direct.rows[0];
    }
  }

  const keywords = extractKeywords(rawNama);
  if (keywords.length > 0) {
    const conditions = keywords.map((_, idx) => `rooms.nama ILIKE $${idx + 1}`);
    const values = keywords.map((kw) => `%${kw}%`);

    const allMatch = await pool.query(
      `
      SELECT
        rooms.id,
        rooms.nama AS nama_ruangan,
        rooms.lantai,
        rooms.building_id,
        buildings.nama AS nama_gedung
      FROM rooms
      JOIN buildings ON rooms.building_id = buildings.id
      WHERE ${conditions.join(" AND ")}
      ORDER BY rooms.id
      LIMIT 1;
      `,
      values
    );

    if (allMatch.rows.length > 0) {
      return allMatch.rows[0];
    }
  }

  return null;
}

export async function listRoomsByBuilding(pool, rawGedung = "") {
  const normalized = normalizeCampusQuery(rawGedung);

  if (!normalized || /^(semua|all|kampus)$/i.test(normalized)) {
    const allRooms = await pool.query(`
      SELECT
        rooms.id,
        rooms.nama AS nama_ruangan,
        rooms.lantai,
        buildings.nama AS nama_gedung
      FROM rooms
      JOIN buildings ON rooms.building_id = buildings.id
      ORDER BY buildings.id, rooms.lantai, rooms.nama;
    `);
    return allRooms.rows;
  }

  const direct = await pool.query(
    `
    SELECT
      rooms.id,
      rooms.nama AS nama_ruangan,
      rooms.lantai,
      buildings.nama AS nama_gedung
    FROM rooms
    JOIN buildings ON rooms.building_id = buildings.id
    WHERE buildings.nama ILIKE $1
    ORDER BY rooms.lantai, rooms.nama;
    `,
    [`%${normalized}%`]
  );

  if (direct.rows.length > 0) {
    return direct.rows;
  }

  const keywords = extractKeywords(rawGedung);
  if (keywords.length > 0) {
    const conditions = keywords.map(
      (_, idx) => `buildings.nama ILIKE $${idx + 1}`
    );
    const values = keywords.map((kw) => `%${kw}%`);

    const fallback = await pool.query(
      `
      SELECT
        rooms.id,
        rooms.nama AS nama_ruangan,
        rooms.lantai,
        buildings.nama AS nama_gedung
      FROM rooms
      JOIN buildings ON rooms.building_id = buildings.id
      WHERE ${conditions.join(" AND ")}
      ORDER BY rooms.lantai, rooms.nama;
      `,
      values
    );

    return fallback.rows;
  }

  return [];
}
