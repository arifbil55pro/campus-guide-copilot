/* ===== TOOL GET ADVISOR ===== */

import pool from "@/lib/db";
import { getSessionStudentId } from "@/lib/auth";

export async function GET(request) {
  try {
    const studentId = await getSessionStudentId();

    if (!studentId) {
      return Response.json(
        {
          success: false,
          message: "Belum login. Silakan login terlebih dahulu.",
        },
        { status: 401 }
      );
    }

    /* ===== AMBIL NIM OPSIONAL ===== */

    const { searchParams } = new URL(request.url);
    const requestedNim = searchParams.get("nim");

    /* ===== CEK DATA DOSEN WALI BERDASARKAN SESI ===== */

    const result = await pool.query(
      `
      SELECT
        students.nim,
        students.nama AS nama_mahasiswa,
        lecturers.nama AS dosen_wali
      FROM students
      JOIN lecturers
        ON students.dosen_wali_id = lecturers.id
      WHERE students.id = $1
      LIMIT 1;
      `,
      [studentId]
    );

    /* ===== DATA TIDAK DITEMUKAN ===== */

    if (result.rows.length === 0) {
      return Response.json({
        success: false,
        message: "Data dosen wali mahasiswa tidak ditemukan.",
      });
    }

    if (requestedNim && requestedNim !== result.rows[0].nim) {
      return Response.json(
        {
          success: false,
          message: "Akses ditolak. Anda hanya dapat melihat dosen wali milik sendiri.",
        },
        { status: 403 }
      );
    }

    /* ===== KEMBALIKAN DATA ===== */

    return Response.json({
      success: true,
      data: result.rows[0],
    });

  } catch (error) {

    console.error("Get Advisor Error:", error);

    return Response.json(
      {
        success: false,
        message: "Gagal mengambil data dosen wali.",
      },
      {
        status: 500,
      }
    );
  }
}