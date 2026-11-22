-- Skema Database Campus Guide Copilot (Updated)

CREATE TABLE attendance (
  id INTEGER PRIMARY KEY,
  student_id INTEGER NOT NULL,
  rfid_card_id INTEGER NOT NULL,
  attendance_date DATE NOT NULL,
  attendance_time TIME WITHOUT TIME ZONE NOT NULL,
  status CHARACTER VARYING(20) NOT NULL,
  method CHARACTER VARYING(20) NOT NULL,
  device_name CHARACTER VARYING(64),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL,
  FOREIGN KEY (student_id) REFERENCES students(id),
  FOREIGN KEY (rfid_card_id) REFERENCES rfid_cards(id)
);

CREATE TABLE buildings (
  id INTEGER PRIMARY KEY,
  nama CHARACTER VARYING(255) NOT NULL
);

CREATE TABLE lecturers (
  id INTEGER PRIMARY KEY,
  nama CHARACTER VARYING(255) NOT NULL
);

CREATE TABLE locations (
  id INTEGER PRIMARY KEY,
  nama CHARACTER VARYING(255) NOT NULL,
  tipe CHARACTER VARYING(100),
  latitude NUMERIC,
  longitude NUMERIC,
  deskripsi_lokasi CHARACTER VARYING(255)
);

CREATE TABLE rfid_cards (
  id INTEGER PRIMARY KEY,
  student_id INTEGER NOT NULL,
  card_uid CHARACTER VARYING(64) NOT NULL,
  is_active BOOLEAN NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
  FOREIGN KEY (student_id) REFERENCES students(id)
);

CREATE TABLE rooms (
  id INTEGER PRIMARY KEY,
  nama CHARACTER VARYING(255) NOT NULL,
  lantai CHARACTER VARYING(50),
  building_id INTEGER,
  FOREIGN KEY (building_id) REFERENCES buildings(id),
  FOREIGN KEY (building_id) REFERENCES buildings(id)
);

CREATE TABLE schedules (
  id INTEGER PRIMARY KEY,
  nama_kegiatan CHARACTER VARYING(255) NOT NULL,
  room_id INTEGER,
  hari CHARACTER VARYING(20) NOT NULL,
  mulai TIME WITHOUT TIME ZONE NOT NULL,
  selesai TIME WITHOUT TIME ZONE NOT NULL,
  FOREIGN KEY (room_id) REFERENCES rooms(id),
  FOREIGN KEY (room_id) REFERENCES rooms(id)
);

CREATE TABLE student_credentials (
  id INTEGER PRIMARY KEY,
  student_id INTEGER NOT NULL,
  pin_hash TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
  FOREIGN KEY (student_id) REFERENCES students(id)
);

CREATE TABLE students (
  id INTEGER PRIMARY KEY,
  nim CHARACTER VARYING(50) NOT NULL,
  nama CHARACTER VARYING(255) NOT NULL,
  prodi CHARACTER VARYING(100),
  semester INTEGER,
  dosen_wali_id INTEGER,
  FOREIGN KEY (dosen_wali_id) REFERENCES lecturers(id),
  FOREIGN KEY (dosen_wali_id) REFERENCES lecturers(id)
);

