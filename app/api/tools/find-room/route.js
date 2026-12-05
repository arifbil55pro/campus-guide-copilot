/* ===== TOOL FIND ROOM ===== */

import pool from "@/lib/db";
import { findCampusRoom } from "@/lib/campus-search";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const nama = searchParams.get("nama");

    if (!nama) {
      return Response.json(
        {
          success: false,
          message: "Nama ruangan harus diisi.",
        },
        { status: 400 }
      );
    }

    const room = await findCampusRoom(pool, nama);

    if (!room) {
      return Response.json({
        success: false,
        message: "Ruangan tidak ditemukan.",
      });
    }

    return Response.json({
      success: true,
      data: {
        id: room.id,
        nama_ruangan: room.nama_ruangan,
        lantai: room.lantai,
        nama_gedung: room.nama_gedung,
      },
    });
  } catch (error) {
    console.error("Find Room Error:", error);

    return Response.json(
      {
        success: false,
        message: "Gagal mencari ruangan.",
      },
      { status: 500 }
    );
  }
}
