import pool from "@/lib/db";
import { setSession } from "@/lib/auth";
import { verifyPin } from "@/lib/pin.mjs";

/* ===== RATE LIMITER LOGIN (ANTI BRUTE FORCE) ===== */
const loginAttempts = new Map();
const MAX_LOGIN_ATTEMPTS = 5; // Maksimal 5x percobaan gagal
const BLOCK_DURATION_MS = 5 * 60 * 1000; // Blokir sementara 5 menit

function getClientKey(request, nim) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown-ip";
  return `${ip}:${nim || "unknown-nim"}`;
}

function isLoginBlocked(key) {
  const record = loginAttempts.get(key);
  if (!record) return false;

  const now = Date.now();
  if (now - record.firstAttempt > BLOCK_DURATION_MS) {
    loginAttempts.delete(key);
    return false;
  }

  return record.count >= MAX_LOGIN_ATTEMPTS;
}

function recordFailedAttempt(key) {
  const now = Date.now();
  const record = loginAttempts.get(key);

  if (!record || now - record.firstAttempt > BLOCK_DURATION_MS) {
    loginAttempts.set(key, { count: 1, firstAttempt: now });
  } else {
    record.count += 1;
  }
}

function clearFailedAttempts(key) {
  loginAttempts.delete(key);
}

export async function POST(request) {
  try {
    const body = await request.json();
    const nim = typeof body.nim === "string" ? body.nim.trim() : "";
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";

    const attemptKey = getClientKey(request, nim);

    // 1. Cek apakah IP + NIM sedang diblokir sementara
    if (isLoginBlocked(attemptKey)) {
      return Response.json(
        {
          success: false,
          message: "Terlalu banyak percobaan login gagal. Coba lagi dalam 5 menit.",
        },
        { status: 429 }
      );
    }

    if (!/^\d{6}$/.test(pin)) {
      return Response.json(
        {
          success: false,
          message: "PIN harus terdiri dari 6 angka.",
        },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `
      SELECT students.id, students.nim, students.nama, students.prodi,
        students.semester, student_credentials.pin_hash
      FROM students
      LEFT JOIN student_credentials
        ON student_credentials.student_id = students.id
      WHERE students.nim = $1
      LIMIT 1;
      `,
      [nim]
    );

    const student = result.rows[0];

    if (!student || !student.pin_hash || !(await verifyPin(pin, student.pin_hash))) {
      // 2. Catat percobaan gagal
      recordFailedAttempt(attemptKey);

      return Response.json(
        {
          success: false,
          message: "NIM atau PIN salah.",
        },
        { status: 401 }
      );
    }

    // 3. Reset hitungan gagal jika login berhasil
    clearFailedAttempts(attemptKey);

    await setSession(student.id);

    return Response.json({
      success: true,
      message: "Login berhasil.",
      student: {
        id: student.id,
        nim: student.nim,
        nama: student.nama,
        prodi: student.prodi,
        semester: student.semester,
      },
    });
  } catch (error) {
    console.error("Login Error:", error);

    return Response.json(
      {
        success: false,
        message: "Login gagal diproses.",
      },
      { status: 500 }
    );
  }
}