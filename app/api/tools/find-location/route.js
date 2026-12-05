/* ===== TOOL FIND LOCATION ===== */

import pool from "@/lib/db";
import { findCampusLocation } from "@/lib/campus-search";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const nama = searchParams.get("nama");

    if (!nama) {
      return Response.json(
        {
          success: false,
          message: "Nama lokasi harus diisi.",
        },
        { status: 400 }
      );
    }

    const location = await findCampusLocation(pool, nama);

    if (!location) {
      return Response.json({
        success: false,
        message: "Lokasi tidak ditemukan.",
      });
    }

    return Response.json({
      success: true,
      data: location,
    });
  } catch (error) {
    console.error("Find Location Error:", error);

    return Response.json(
      {
        success: false,
        message: "Gagal mencari lokasi kampus.",
      },
      { status: 500 }
    );
  }
}
