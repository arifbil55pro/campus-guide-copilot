/* ===== IMPORT ===== */

import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { getSessionStudentId } from "@/lib/auth";


/* ===== GET STUDENT INFO ===== */

export async function GET(request) {
  try {
    const studentId = await getSessionStudentId();

    if (!studentId) {
      return NextResponse.json(
        {
          success: false,
          error: "Belum login. Silakan login terlebih dahulu.",
        },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const requestedNim = searchParams.get("nim");

    // Cari mahasiswa berdasarkan sesi login
    const result = await pool.query(
      `
      SELECT
        s.id,
        s.nim,
        s.nama,
        s.prodi,
        s.semester,
        l.nama AS dosen_wali
      FROM students s
      LEFT JOIN lecturers l
        ON s.dosen_wali_id = l.id
      WHERE s.id = $1
      LIMIT 1
      `,
      [studentId]
    );

    // Mahasiswa tidak ditemukan
    if (result.rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Data mahasiswa tidak ditemukan",
        },
        { status: 404 }
      );
    }

    if (requestedNim && requestedNim !== result.rows[0].nim) {
      return NextResponse.json(
        {
          success: false,
          error: "Akses ditolak. Anda hanya dapat melihat data milik sendiri.",
        },
        { status: 403 }
      );
    }

    // Berhasil
    return NextResponse.json({
      success: true,
      student: result.rows[0],
    });

  } catch (error) {
    console.error("GET STUDENT INFO ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Terjadi kesalahan saat mengambil data mahasiswa",
      },
      { status: 500 }
    );
  }
}