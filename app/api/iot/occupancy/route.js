import pool from "@/lib/db";
import { verifyCameraSecret } from "@/lib/camera-auth.mjs";

export async function POST(request) {
  try {
    const secret = request.headers.get("x-camera-secret");

    if (!verifyCameraSecret(secret)) {
      return Response.json(
        { success: false, message: "Perangkat kamera tidak diizinkan." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const roomId = Number(body.room_id);
    const cameraActive = body.camera_active !== false;
    const peopleCount =
      typeof body.people_count === "number" && Number.isInteger(body.people_count)
        ? body.people_count
        : 0;
    const deviceName =
      typeof body.device_name === "string" && body.device_name.trim()
        ? body.device_name.trim().slice(0, 64)
        : "WEBCAM-LAPTOP";

    if (!Number.isInteger(roomId) || roomId <= 0) {
      return Response.json(
        { success: false, message: "room_id tidak valid." },
        { status: 400 }
      );
    }

    if (peopleCount < 0 || peopleCount > 500) {
      return Response.json(
        { success: false, message: "people_count tidak valid." },
        { status: 400 }
      );
    }

    const roomCheck = await pool.query(
      "SELECT id, nama FROM rooms WHERE id = $1 LIMIT 1;",
      [roomId]
    );

    if (roomCheck.rows.length === 0) {
      return Response.json(
        { success: false, message: "Ruangan tidak ditemukan." },
        { status: 404 }
      );
    }

    const isOccupied = cameraActive && peopleCount > 0;
    const effectiveCount = cameraActive ? peopleCount : 0;

    const result = await pool.query(
      `
      INSERT INTO room_occupancy (
        room_id,
        people_count,
        is_occupied,
        is_camera_active,
        device_name,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (room_id)
      DO UPDATE SET
        people_count = EXCLUDED.people_count,
        is_occupied = EXCLUDED.is_occupied,
        is_camera_active = EXCLUDED.is_camera_active,
        device_name = EXCLUDED.device_name,
        updated_at = NOW()
      RETURNING room_id, people_count, is_occupied, is_camera_active, updated_at;
      `,
      [roomId, effectiveCount, isOccupied, cameraActive, deviceName]
    );

    return Response.json({
      success: true,
      message: cameraActive
        ? "Data okupansi kamera berhasil diperbarui."
        : "Kamera ruangan dinonaktifkan.",
      room: roomCheck.rows[0],
      occupancy: result.rows[0],
    });
  } catch (error) {
    console.error("Camera Occupancy Error:", error);

    return Response.json(
      { success: false, message: "Gagal memproses data kamera." },
      { status: 500 }
    );
  }
}
