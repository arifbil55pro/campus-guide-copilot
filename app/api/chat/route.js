import { GoogleGenAI } from "@google/genai";
import pool from "@/lib/db";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

/* ===== TOOL FIND LOCATION ===== */

const findLocationTool = {
  functionDeclarations: [
    {
      name: "find_location",
      description:
        "Mencari lokasi atau gedung kampus berdasarkan nama dari database kampus.",
      parameters: {
        type: "OBJECT",
        properties: {
          nama: {
            type: "STRING",
            description: "Nama lokasi yang ingin dicari.",
          },
        },
        required: ["nama"],
      },
    },
  ],
};


/* ===== TOOL FIND ROOM ===== */

const findRoomTool = {
  functionDeclarations: [
    {
      name: "find_room",
      description:
        "Mencari ruangan atau laboratorium kampus berdasarkan nama dari database kampus.",
      parameters: {
        type: "OBJECT",
        properties: {
          nama: {
            type: "STRING",
            description: "Nama ruangan atau laboratorium yang ingin dicari.",
          },
        },
        required: ["nama"],
      },
    },
  ],
};

/* ===== TOOL GET ADVISOR ===== */

const getAdvisorTool = {
  functionDeclarations: [
    {
      name: "get_advisor",
      description:
        "Mengambil informasi dosen wali mahasiswa berdasarkan NIM dari database kampus.",
      parameters: {
        type: "OBJECT",
        properties: {
          nim: {
            type: "STRING",
            description:
              "NIM mahasiswa yang ingin diketahui dosen walinya.",
          },
        },
        required: ["nim"],
      },
    },
  ],
};

/* ===== TOOL GET SCHEDULE ===== */

const getScheduleTool = {
  functionDeclarations: [
    {
      name: "get_schedule",
      description:
        "Mengambil jadwal kegiatan kampus berdasarkan hari dari database kampus.",
      parameters: {
        type: "OBJECT",
        properties: {
          hari: {
            type: "STRING",
            description:
              "Hari yang ingin dicari jadwalnya, misalnya Senin, Selasa, atau Rabu.",
          },
        },
        required: ["hari"],
      },
    },
  ],
};

/* ===== TOOL GET ROOM STATUS ===== */

const getRoomStatusTool = {
  functionDeclarations: [
    {
      name: "get_room_status",
      description:
        "Mengecek apakah suatu ruangan sedang digunakan atau kosong berdasarkan nama ruangan, hari, dan jam.",
      parameters: {
        type: "OBJECT",
        properties: {
          room: {
            type: "STRING",
            description:
              "Nama ruangan atau laboratorium yang ingin dicek.",
          },

          hari: {
            type: "STRING",
            description:
              "Hari yang ingin dicek, misalnya Senin, Selasa, atau Rabu.",
          },

          jam: {
            type: "STRING",
            description:
              "Jam yang ingin dicek dengan format HH:MM, misalnya 09:00.",
          },
        },
        required: ["room", "hari", "jam"],
      },
    },
  ],
};

  /* ===== TOOL GET STUDENT INFO ===== */

const getStudentInfoTool = {
  functionDeclarations: [
    {
      name: "get_student_info",
      description:
        "Mengambil informasi mahasiswa berdasarkan NIM dari database kampus.",
      parameters: {
        type: "OBJECT",
        properties: {
          nim: {
            type: "STRING",
            description: "Nomor Induk Mahasiswa (NIM) yang ingin dicari.",
          },
        },
        required: ["nim"],
      },
    },
  ],
};

/* ===== FUNGSI DELAY ===== */

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}


/* ===== FUNGSI GEMINI DENGAN TOOL CALLING ===== */

async function generateWithRetry(
  message,
  messages = [],
  nim = null,
  maxRetries = 3
) {



  for (let attempt = 0; attempt <= maxRetries; attempt++) {

    try {

      console.log(
        `Gemini attempt ${attempt + 1}/${maxRetries + 1}`
      );

     
      /* ===== REQUEST AWAL KE GEMINI ===== */

      let response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",

        config: {
          systemInstruction: `
Kamu adalah NAVIPUS, asisten AI kampus yang fokus pada navigasi dan jadwal.

KONTEKS MAHASISWA AKTIF:
- NIM mahasiswa aktif: ${nim || "belum diketahui"}
- Gunakan NIM aktif saat membutuhkan data mahasiswa.
- Jangan meminta mahasiswa menyebutkan NIM jika NIM aktif sudah tersedia.

FOKUS UTAMA:
1. Navigasi gedung, ruangan, lokasi, lantai, dan status ruangan.
2. Jadwal mata kuliah berdasarkan hari.
3. Informasi dosen wali dan profil mahasiswa dasar.

ATURAN:
- Jawab dengan bahasa Indonesia yang jelas dan ramah.
- Gunakan hasil tool sebagai sumber informasi.
- Jangan menampilkan koordinat latitude atau longitude.
- Jangan mengarang gedung, ruangan, jadwal, atau status.
- Jika data tidak tersedia, katakan bahwa data belum tersedia.
- Jangan menjawab permintaan yang berkaitan dengan KRS, surat, atau layanan administrasi.
- Jelaskan bahwa fokus NAVIPUS adalah navigasi, jadwal, dan status ruangan.

Gunakan tool yang sesuai:
- get_student_info untuk profil mahasiswa.
- get_advisor untuk dosen wali.
- get_schedule untuk jadwal berdasarkan hari.
- get_room_status untuk status penggunaan ruangan.
- find_location untuk gedung atau lokasi kampus.
- find_room untuk ruangan atau laboratorium.
`,

          tools: [
            findLocationTool,
            findRoomTool,
            getAdvisorTool,
            getStudentInfoTool,
            getScheduleTool,
            getRoomStatusTool,
          ],
        },

  contents: [
  ...messages.map((msg) => ({
    role: msg.role === "assistant"
      ? "model"
      : "user",

    parts: [
      {
      text: msg.text || "",
      },
    ],
  })),
],

});


      /* ===== LOOP MULTI-STEP TOOL ===== */

      const toolHistory = [];
      const toolResultsHistory = [];
      const executedToolCalls = new Set();

      for (let toolStep = 0; toolStep < 10; toolStep++) {

        console.log(
          `Tool step ${toolStep + 1}`
        );


        /* ===== CEK APAKAH GEMINI MEMINTA TOOL ===== */

        const functionCall =
          response.functionCalls?.[0];


        /* ===== JIKA TIDAK ADA TOOL CALL ===== */

        if (!functionCall) {

          console.log(
            "Gemini memberikan jawaban akhir."
          );

          return response;
          }


              /* ===== CEK NAMA TOOL ===== */

              console.log(
                "Gemini memanggil tool:",
                functionCall.name
              );

              toolHistory.push(functionCall.name);

              const toolCallKey = `${functionCall.name}:${JSON.stringify(functionCall.args || {})}`;

              if (executedToolCalls.has(toolCallKey)) {
                console.log(
                  "Tool duplikat dihentikan:",
                  toolCallKey
                );

                const previousResult =
                  toolResultsHistory.find(
                    (item) => item.tool === functionCall.name
                  )?.result;

                if (functionCall.name === "get_room_status" && previousResult) {
                  if (previousResult.status === "digunakan") {
                    return {
                      text: `Ruangan ${previousResult.ruangan.nama} sedang digunakan untuk ${previousResult.jadwal.nama_kegiatan} pada pukul ${previousResult.jadwal.mulai}-${previousResult.jadwal.selesai}.`,
                    };
                  }

                  if (previousResult.status === "kosong") {
                    return {
                      text: `Ruangan ${previousResult.ruangan.nama} saat ini kosong atau tersedia.`,
                    };
                  }
                }

                return {
                  text: previousResult
                    ? "Informasi sudah berhasil diperoleh dari database. Silakan cek hasil yang tersedia pada aplikasi."
                    : "Maaf, hasil pengecekan ruangan sudah diperoleh tetapi belum dapat diringkas.",
                };
              }

              executedToolCalls.add(toolCallKey);

              if (toolHistory.length >= 3) {
        const lastThreeTools = toolHistory.slice(-3);

        if (
          lastThreeTools[0] === lastThreeTools[1] &&
          lastThreeTools[1] === lastThreeTools[2]
        ) {
          console.log(
            "Agent menghentikan loop tool:",
            functionCall.name
          );

          return {
            text: "Maaf, saya tidak dapat menyelesaikan permintaan tersebut.",
          };
        }
      }

                if (toolHistory.length >= 4) {
  const lastFourTools = toolHistory.slice(-4);

  if (
    lastFourTools[0] === lastFourTools[2] &&
    lastFourTools[1] === lastFourTools[3] &&
    lastFourTools[0] !== lastFourTools[1]
  ) {
    console.log(
      "Agent menghentikan pola tool berulang:",
      lastFourTools
    );

    // Tempatkan kode fallback Gemini DI SINI
    response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      config: {
        systemInstruction: `
Kamu adalah Campus Guide Copilot.

Agent sudah memperoleh hasil dari beberapa tool.

Jangan memanggil tool lagi.
Gunakan hasil tool yang sudah tersedia untuk menjawab pertanyaan user.
Gabungkan semua informasi yang relevan menjadi satu jawaban.
Jangan mengarang informasi.

Jawab dalam bahasa Indonesia yang jelas dan ramah.
`,
      },
      contents: [
        {
          role: "user",
          parts: [
            {
              text: message,
            },
          ],
        },
        {
          role: "user",
          parts: [
            {
              text: JSON.stringify(toolResultsHistory),
            },
          ],
        },
      ],
    });

    return response;
  }

}





        let toolResult;


        /* ================================================== */
        /* ===== TOOL FIND LOCATION ========================= */
        /* ================================================== */

        if (functionCall.name === "find_location") {

          const nama =
            functionCall.args?.nama;

          const result = await pool.query(
            `
            SELECT
              id,
              nama,
              tipe,
              deskripsi_lokasi
            FROM locations
            WHERE nama ILIKE $1
            ORDER BY id
            LIMIT 1;
            `,
            [`%${nama}%`]
          );


          if (result.rows.length > 0) {

            toolResult = {
              success: true,
              data: result.rows[0],
            };

          } else {

            toolResult = {
              success: false,
              message: "Lokasi tidak ditemukan.",
            };

          }
        }


        /* ================================================== */
        /* ===== TOOL FIND ROOM ============================= */
        /* ================================================== */

        else if (functionCall.name === "find_room") {

          const nama =
            functionCall.args?.nama;

          const result = await pool.query(
            `
            SELECT
              rooms.id,
              rooms.nama AS nama_ruangan,
              rooms.lantai,
              buildings.nama AS nama_gedung
            FROM rooms
            JOIN buildings
              ON rooms.building_id = buildings.id
            WHERE rooms.nama ILIKE $1
            ORDER BY rooms.id
            LIMIT 1;
            `,
            [`%${nama}%`]
          );


          if (result.rows.length > 0) {

            toolResult = {
              success: true,
              data: result.rows[0],
            };

          } else {

            toolResult = {
              success: false,
              message: "Ruangan tidak ditemukan.",
            };

          }
        }


        /* ================================================== */
        /* ===== TOOL GET ADVISOR =========================== */
        /* ================================================== */

        else if (functionCall.name === "get_advisor") {

          const nim =
            functionCall.args?.nim;

          const result = await pool.query(
            `
            SELECT
              students.nim,
              students.nama AS nama_mahasiswa,
              lecturers.nama AS dosen_wali
            FROM students
            JOIN lecturers
              ON students.dosen_wali_id = lecturers.id
            WHERE students.nim = $1
            LIMIT 1;
            `,
            [nim]
          );


          if (result.rows.length > 0) {

            toolResult = {
              success: true,
              data: result.rows[0],
            };

          } else {

            toolResult = {
              success: false,
              message:
                "Data dosen wali mahasiswa tidak ditemukan.",
            };

          }
        }


        /* ================================================== */
        /* ===== TOOL GET STUDENT INFO ====================== */
        /* ================================================== */

        else if (functionCall.name === "get_student_info") {

          const nim =
            functionCall.args?.nim;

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
            WHERE s.nim = $1;
            `,
            [nim]
          );


          if (result.rows.length > 0) {

            toolResult = {
              success: true,
              data: result.rows[0],
            };

          } else {

            toolResult = {
              success: false,
              message:
                "Mahasiswa dengan NIM tersebut tidak ditemukan.",
            };

          }
        }


        /* ================================================== */
        /* ===== TOOL GET SCHEDULE ========================== */
        /* ================================================== */

        else if (functionCall.name === "get_schedule") {

          const hari =
            functionCall.args?.hari;

          const result = await pool.query(
            `
            SELECT
              schedules.id,
              schedules.nama_kegiatan,
              rooms.nama AS ruangan,
              schedules.hari,
              schedules.mulai,
              schedules.selesai
            FROM schedules
            JOIN rooms
              ON schedules.room_id = rooms.id
            WHERE LOWER(schedules.hari) = LOWER($1)
            ORDER BY schedules.mulai ASC;
            `,
            [hari]
          );


          if (result.rows.length > 0) {

            toolResult = {
              success: true,
              hari: hari,
              jumlah: result.rows.length,
              data: result.rows,
            };

          } else {

            toolResult = {
              success: false,
              message:
                `Tidak ada jadwal pada hari ${hari}.`,
              data: [],
            };

          }
        }


        /* ================================================== */
        /* ===== TOOL GET ROOM STATUS ======================= */
        /* ================================================== */

        else if (functionCall.name === "get_room_status") {

          const room =
            functionCall.args?.room;

          const hari =
            functionCall.args?.hari;

          const jam =
            functionCall.args?.jam;


          const roomResult = await pool.query(
            `
            SELECT
              id,
              nama,
              lantai,
              building_id
            FROM rooms
            WHERE nama ILIKE $1
            ORDER BY id
            LIMIT 1;
            `,
            [`%${room}%`]
          );


          if (roomResult.rows.length === 0) {

            toolResult = {
              success: false,
              message: "Ruangan tidak ditemukan.",
            };

          } else {

            const roomData =
              roomResult.rows[0];


            const scheduleResult =
              await pool.query(
                `
                SELECT
                  schedules.id,
                  schedules.nama_kegiatan,
                  schedules.hari,
                  schedules.mulai,
                  schedules.selesai
                FROM schedules
                WHERE schedules.room_id = $1
                  AND LOWER(schedules.hari) = LOWER($2)
                  AND $3::time >= schedules.mulai
                  AND $3::time < schedules.selesai
                ORDER BY schedules.mulai ASC
                LIMIT 1;
                `,
                [
                  roomData.id,
                  hari,
                  jam,
                ]
              );


            if (scheduleResult.rows.length > 0) {

              toolResult = {
                success: true,
                status: "digunakan",
                ruangan: roomData,
                jadwal: scheduleResult.rows[0],
              };

            } else {

              toolResult = {
                success: true,
                status: "kosong",
                ruangan: roomData,
                jadwal: null,
              };

            }
          }
        }


        /* ================================================== */
        /* ===== TOOL TIDAK DIKENAL ========================= */
        /* ================================================== */

        else {

          toolResult = {
            success: false,
            message:
              `Tool ${functionCall.name} tidak dikenali.`,
          };

          console.error(
            "Tool tidak dikenali:",
            functionCall.name
          );
        }


        /* ================================================== */
        /* ===== KIRIM HASIL TOOL KEMBALI KE GEMINI ========= */
        /* ================================================== */
        toolResultsHistory.push({
        tool: functionCall.name,
        result: toolResult,
      });


        response = await ai.models.generateContent({

          model: "gemini-3.5-flash-lite",

          config: {
            systemInstruction: `
Kamu adalah NAVIPUS.

Gunakan hasil tool sebagai sumber informasi utama.
Jangan mengarang gedung, ruangan, jadwal, status, atau data mahasiswa.
Berikan jawaban akhir kepada mahasiswa sekarang.
Jangan memanggil atau menawarkan pemanggilan tool lagi.
Jawab dengan bahasa Indonesia yang jelas dan ramah.
Jangan menjawab permintaan KRS, surat, atau layanan administrasi.
`,
          },

          contents: [

              /* ===== PESAN USER ASLI ===== */

              {
                role: "user",
                parts: [
                  {
                    text: message,
                  },
                ],
              },

              /* ===== HASIL TOOL YANG SUDAH DIJALANKAN ===== */

              ...toolResultsHistory.map((item) => ({
                role: "user",
                parts: [
                  {
                    text: `Hasil tool ${item.tool}:\n${JSON.stringify(item.result)}`,
                  },
                ],
              })),

              /* ===== RESPONSE GEMINI SEBELUM TOOL ===== */

              response.candidates[0].content,

              /* ===== HASIL TOOL TERBARU ===== */

              {
                role: "user",
                parts: [
                  {
                    functionResponse: {
                      id: functionCall.id,
                      name: functionCall.name,
                      response: toolResult,
                    },
                  },
                ],
              },

            ],
        });

        return response;
      }

    } catch (error) {

      const status = error.status;

      console.error(
        `Gemini attempt ${attempt + 1} gagal. Status: ${status}`
      );


      /* ===== CEK APAKAH ERROR BISA DI-RETRY ===== */

      const isRetryable =
        status === 408 ||
        status === 429 ||
        status >= 500;


      if (!isRetryable || attempt === maxRetries) {
        throw error;
      }


      /* ===== EXPONENTIAL BACKOFF ===== */

      const delay =
        1000 * Math.pow(2, attempt);


      console.log(
        `Retry dalam ${delay / 1000} detik...`
      );


      await sleep(delay);
    }
  }
}

/* ===== API CHAT ===== */

export async function POST(request) {
  try {
    const body = await request.json();

    const message = body.message;

    const messages =
  Array.isArray(body.messages)
    ? body.messages
    : [];
    
    const nim = body.nim || null;

    const response = await generateWithRetry(
  message,
  messages,
  nim,
  3
);


    return Response.json({
      reply: response.text,
      preview: false,
    });


  } catch (error) {

    console.error("Gemini Error:", error);


    return Response.json(
      {
        reply:
          "Maaf, terjadi kesalahan saat menghubungi AI.",
      },
      {
        status: 500,
      }
    );
  }
}
