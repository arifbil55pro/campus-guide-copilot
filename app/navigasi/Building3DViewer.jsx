"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MapControls } from "three/addons/controls/MapControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/* ===== KONVERSI KOORDINAT DENAH (s, t) -> THREE.JS (X, Z) ===== */
const SCALE_PX = 0.075;
const X0_PX = 276.0;
const Y0_PX = 440.0;

function stToThreeXZ(s, t) {
  const xPx = 0.5 * (s + t);
  const yPx = 0.5 * (s - t);
  return [(xPx - X0_PX) * SCALE_PX, (yPx - Y0_PX) * SCALE_PX];
}

function rectPolyXZ(s0, s1, t0, t1, pad = 1.6) {
  const sa = Math.min(s0, s1) - pad;
  const sb = Math.max(s0, s1) + pad;
  const ta = Math.min(t0, t1) - pad;
  const tb = Math.max(t0, t1) + pad;
  return [
    stToThreeXZ(sa, ta),
    stToThreeXZ(sb, ta),
    stToThreeXZ(sb, tb),
    stToThreeXZ(sa, tb),
  ];
}

function pointInPolygonXZ(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/* ===== METADATA RUANGAN 3D (POLIGON PRESISI UNTUK KLIK LANTAI & DINDING DALAM) ===== */
export const ROOMS_3D_META = [
  {
    slug: "perpustakaan",
    padName: "RoomPad_perpustakaan",
    display: "Perpustakaan",
    aliases: ["perpustakaan"],
    floor: 1,
    zoom: 2.0,
    targetThree: [-6.75, 0.826, -4.425],
    polyXZ: rectPolyXZ(462, 672, -248, -142),
  },
  {
    slug: "aula",
    padName: "RoomPad_aula",
    display: "Aula 1.1",
    aliases: ["aula", "aula 1.1", "1.1"],
    floor: 1,
    zoom: 1.85,
    targetThree: [8.344, 0.826, -2.869],
    polyXZ: rectPolyXZ(695, 883, -119, 103),
  },
  {
    slug: "python",
    padName: "RoomPad_python",
    display: "Python",
    aliases: ["python", "pyton", "lab python"],
    floor: 2,
    zoom: 2.35,
    targetThree: [-8.381, 3.625, -6.731],
    polyXZ: rectPolyXZ(462, 567, -230, -142),
  },
  {
    slug: "lab_arnold",
    padName: "RoomPad_lab_arnold",
    display: "Lab Arnold",
    aliases: ["lab arnold", "arnold"],
    floor: 2,
    zoom: 2.35,
    targetThree: [-4.444, 3.625, -2.794],
    polyXZ: rectPolyXZ(567, 672, -230, -142),
  },
  {
    slug: "steve_jobs",
    padName: "RoomPad_steve_jobs",
    display: "Steve Jobs",
    aliases: ["steve jobs", "stave job", "steve job", "lab steve jobs"],
    floor: 2,
    zoom: 2.45,
    targetThree: [-7.931, 3.625, 1.856],
    polyXZ: rectPolyXZ(598, 672, -331, -258),
  },
  {
    slug: "ruang_dosen_ti",
    padName: "RoomPad_ruang_dosen_ti",
    display: "Ruang Dosen TI",
    aliases: ["ruang dosen ti", "dosen ti"],
    floor: 2,
    zoom: 2.1,
    targetThree: [6.225, 3.625, -4.537],
    polyXZ: rectPolyXZ(695, 782, -119, 78),
  },
  {
    slug: "ruang_dosen_trkj",
    padName: "RoomPad_ruang_dosen_trkj",
    display: "Ruang Dosen TRKJ",
    aliases: ["ruang dosen trkj", "dosen trkj"],
    floor: 2,
    zoom: 2.35,
    targetThree: [12.319, 3.625, -2.531],
    polyXZ: rectPolyXZ(810, 883, -22, 90),
  },
  {
    slug: "bill_gate",
    padName: "RoomPad_bill_gate",
    display: "Bill Gate",
    aliases: ["bill gate", "bill gates", "lab bill gate"],
    floor: 3,
    zoom: 2.15,
    targetThree: [-7.012, 6.425, -5.362],
    polyXZ: rectPolyXZ(462, 640, -230, -142),
  },
  {
    slug: "alkawarizmi",
    padName: "RoomPad_alkawarizmi",
    display: "Alkawarizmi",
    aliases: ["alkawarizmi", "al khawarizmi", "al-khawarizmi"],
    floor: 3,
    zoom: 2.65,
    targetThree: [-0.05, 6.425, -0.837],
    polyXZ: [
      stToThreeXZ(671, -141),
      stToThreeXZ(671, -189),
      stToThreeXZ(712, -189),
      stToThreeXZ(738, -163),
      stToThreeXZ(738, -118),
      stToThreeXZ(694, -118),
    ],
  },
  {
    slug: "lab_linus",
    padName: "RoomPad_lab_linus",
    display: "Lab Linus",
    aliases: ["lab linus", "linus"],
    floor: 3,
    zoom: 2.15,
    targetThree: [6.825, 6.425, -5.138],
    polyXZ: rectPolyXZ(695, 782, -87, 78),
  },
  {
    slug: "kenneth_thompson",
    padName: "RoomPad_kenneth_thompson",
    display: "Kenneth Thompson",
    aliases: ["kenneth thompson", "lab kenneth thompson"],
    floor: 3,
    zoom: 2.15,
    targetThree: [11.1, 6.425, -1.312],
    polyXZ: rectPolyXZ(810, 883, -87, 90),
  },
];

export function findRoom3DMeta(roomName) {
  if (!roomName) return null;
  const norm = String(roomName).trim().toLowerCase();
  return (
    ROOMS_3D_META.find(
      (m) =>
        m.aliases.includes(norm) ||
        m.aliases.some((alias) => norm.includes(alias) || alias.includes(norm)),
    ) || null
  );
}

const ISO_CAMERA_OFFSET = new THREE.Vector3(1.5, 25.5, 24.5);
const DEFAULT_TARGET = new THREE.Vector3(0.15, 2.6, -1.25);
const BASE_FRUSTUM_SIZE = 27.5;
const FLOOR_HEIGHT = 2.8;
// Tinggi pangkas dinding lantai aktif tepat sedikit di atas kusen pintu (sesuai garis biru Gambar 2)
const CUTAWAY_WALL_REL_HEIGHT = 2.15;

function isWallMeshName(name) {
  return (
    name.startsWith("Wall_") ||
    name.startsWith("L2W_") ||
    name.startsWith("L3W_")
  );
}

export default function Building3DViewer({
  selectedRoom,
  roomStatus,
  roomStatuses = {},
  rooms = [],
  activeFloor = 3,
  onChangeFloor,
  onSelectRoom,
  isDark = true,
}) {
  const mountRef = useRef(null);
  const pinElsRef = useRef({});
  const onSelectRoomRef = useRef(onSelectRoom);
  const activeFloorRef = useRef(activeFloor);
  const selectedSlugRef = useRef(null);
  const initialDarkRef = useRef(isDark);

  const [loading, setLoading] = useState(true);

  const matchedMeta = useMemo(
    () => (selectedRoom ? findRoom3DMeta(selectedRoom.nama_ruangan) : null),
    [selectedRoom],
  );
  const unmappedNotice = Boolean(selectedRoom && !matchedMeta);

  useEffect(() => {
    onSelectRoomRef.current = onSelectRoom;
  }, [onSelectRoom]);

  useEffect(() => {
    activeFloorRef.current = activeFloor;
  }, [activeFloor]);

  useEffect(() => {
    selectedSlugRef.current = matchedMeta ? matchedMeta.slug : null;
  }, [matchedMeta]);

  // Peta cepat slug ruangan -> data status live/jadwal dari database
  const roomStatusBySlug = useMemo(() => {
    const map = {};
    ROOMS_3D_META.forEach((meta) => {
      const dbRoom = rooms.find((r) => {
        const m = findRoom3DMeta(r.nama_ruangan);
        return m && m.slug === meta.slug;
      });
      if (dbRoom) {
        const st =
          selectedRoom?.id === dbRoom.id && roomStatus
            ? roomStatus
            : roomStatuses[dbRoom.id];
        if (st) {
          map[meta.slug] = st;
        }
      }
    });
    return map;
  }, [rooms, roomStatuses, roomStatus, selectedRoom]);

  const engineRef = useRef({
    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    floorGroups: {},
    padMeshes: {},
    solidMeshesByFloor: { 1: [], 2: [], 3: [] },
    wallRecordsByFloor: { 1: [], 2: [], 3: [] },
    pinAnchors: {},
    goalTarget: DEFAULT_TARGET.clone(),
    goalZoom: 1.0,
    isAnimatingCamera: false,
    activeSlug: null,
    hoveredSlug: null,
  });

  /* ===== HELPER TOGGLE PILIH RUANGAN (KLIK LAGI = ZOOM OUT KAMERA NORMAL) ===== */
  const triggerRoomToggle = (meta) => {
    if (!meta || !onSelectRoomRef.current) return;
    if (selectedSlugRef.current === meta.slug) {
      // Klik ruangan yang sedang aktif -> reset zoom kembali ke tampilan normal lantai tersebut
      onSelectRoomRef.current(null, { keepFloor: true });
    } else {
      onSelectRoomRef.current(meta);
    }
  };

  /* ===== INISIALISASI SCENE THREE.JS & LOAD 3 FILE GLB ===== */
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 480;
    const aspect = width / height;
    const isLowEndOrMobile =
      typeof window !== "undefined" &&
      (window.matchMedia("(max-width: 768px)").matches ||
        window.matchMedia("(pointer: coarse)").matches ||
        (navigator.deviceMemory && navigator.deviceMemory <= 4));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(
      initialDarkRef.current ? "#0d1622" : "#182635",
    );

    const camera = new THREE.OrthographicCamera(
      (-BASE_FRUSTUM_SIZE * aspect) / 2,
      (BASE_FRUSTUM_SIZE * aspect) / 2,
      BASE_FRUSTUM_SIZE / 2,
      -BASE_FRUSTUM_SIZE / 2,
      -100,
      250,
    );
    camera.position.copy(DEFAULT_TARGET).add(ISO_CAMERA_OFFSET);
    camera.lookAt(DEFAULT_TARGET);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isLowEndOrMobile,
      powerPreference: isLowEndOrMobile ? "default" : "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isLowEndOrMobile ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.35);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    dirLight.position.set(-14, 28, 18);
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.85);
    fillLight.position.set(18, 20, 12);
    scene.add(fillLight);

    const groundGeo = new THREE.PlaneGeometry(140, 140);
    const groundMat = new THREE.MeshStandardMaterial({
      color: initialDarkRef.current ? 0x0a111a : 0x131f2c,
      roughness: 0.92,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -0.23;
    scene.add(groundMesh);

    const controls = new MapControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.copy(DEFAULT_TARGET);
    controls.minZoom = 0.65;
    controls.maxZoom = 4.5;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.minPolarAngle = Math.PI / 6;

    const stopAutoAnim = () => {
      engineRef.current.isAnimatingCamera = false;
    };
    controls.addEventListener("start", stopAutoAnim);

    const eng = engineRef.current;
    eng.scene = scene;
    eng.camera = camera;
    eng.renderer = renderer;
    eng.controls = controls;
    eng.floorGroups = {};
    eng.padMeshes = {};
    eng.solidMeshesByFloor = { 1: [], 2: [], 3: [] };
    eng.wallRecordsByFloor = { 1: [], 2: [], 3: [] };
    eng.pinAnchors = {};

    ROOMS_3D_META.forEach((m) => {
      eng.pinAnchors[m.slug] = new THREE.Vector3(
        m.targetThree[0],
        m.targetThree[1] + 0.95,
        m.targetThree[2],
      );
    });

    const loader = new GLTFLoader();
    let cancelled = false;

    Promise.all([
      loader.loadAsync("/models/lantai1.glb"),
      loader.loadAsync("/models/lantai2.glb"),
      loader.loadAsync("/models/lantai3.glb"),
    ])
      .then(([g1, g2, g3]) => {
        if (cancelled) return;
        const models = [
          [1, g1.scene],
          [2, g2.scene],
          [3, g3.scene],
        ];

        models.forEach(([flNum, root]) => {
          root.name = `FloorGroup_${flNum}`;
          root.updateMatrixWorld(true);

          const mergeBuckets = new Map();
          const toDetach = [];

          root.traverse((child) => {
            if (!child.isMesh) return;

            if (child.name.startsWith("RoomPad_")) {
              const slug = child.name.replace("RoomPad_", "");
              child.material = new THREE.MeshBasicMaterial({
                color: 0x3b82f6,
                transparent: true,
                opacity: 0.0,
                depthWrite: false,
                side: THREE.DoubleSide,
              });
              child.userData.roomSlug = slug;
              child.userData.floor = flNum;
              eng.padMeshes[slug] = child;

              const box = new THREE.Box3().setFromObject(child);
              const center = new THREE.Vector3();
              box.getCenter(center);
              eng.pinAnchors[slug] = new THREE.Vector3(
                center.x,
                center.y + 1.55,
                center.z,
              );
              return;
            }

            if (
              isWallMeshName(child.name) &&
              child.geometry?.attributes?.position
            ) {
              child.userData.floor = flNum;
              eng.solidMeshesByFloor[flNum].push(child);
              child.geometry = child.geometry.clone();
              const posAttr = child.geometry.attributes.position;
              eng.wallRecordsByFloor[flNum].push({
                mesh: child,
                isCap: child.name.includes("_Cap"),
                origArray: Float32Array.from(posAttr.array),
              });
              return;
            }

            // Gabungkan mesh statis per material untuk memangkas draw calls secara drastis
            if (
              !Array.isArray(child.material) &&
              child.geometry?.attributes?.position
            ) {
              const geom = child.geometry.index
                ? child.geometry.toNonIndexed()
                : child.geometry.clone();
              geom.applyMatrix4(child.matrixWorld);
              if (!geom.attributes.normal) {
                geom.computeVertexNormals();
              }
              for (const attrName of Object.keys(geom.attributes)) {
                if (attrName !== "position" && attrName !== "normal") {
                  geom.deleteAttribute(attrName);
                }
              }
              if (!mergeBuckets.has(child.material)) {
                mergeBuckets.set(child.material, []);
              }
              mergeBuckets.get(child.material).push(geom);
              toDetach.push(child);
            } else {
              child.userData.floor = flNum;
              eng.solidMeshesByFloor[flNum].push(child);
            }
          });

          toDetach.forEach((mesh) => {
            if (mesh.parent) mesh.parent.remove(mesh);
            if (mesh.geometry) mesh.geometry.dispose();
          });

          let batchIdx = 0;
          mergeBuckets.forEach((geoms, material) => {
            if (geoms.length === 0) return;
            const mergedGeo = mergeGeometries(geoms, false);
            geoms.forEach((g) => g.dispose());
            if (!mergedGeo) return;
            batchIdx += 1;
            const mergedMesh = new THREE.Mesh(mergedGeo, material);
            mergedMesh.name = `MergedStatic_F${flNum}_${batchIdx}`;
            mergedMesh.userData.floor = flNum;
            root.add(mergedMesh);
            eng.solidMeshesByFloor[flNum].push(mergedMesh);
          });

          eng.floorGroups[flNum] = root;
          scene.add(root);
        });

        setLoading(false);
      })
      .catch((err) => {
        console.error("Gagal memuat model 3D gedung:", err);
        setLoading(false);
      });

    /* ===== DETEKSI RUANGAN DARI LANTAI, MEJA, PAPAN TULIS, & DINDING DALAM ===== */
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const detectRoomAtEvent = (ev) => {
      const curFloor = activeFloorRef.current;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      // Raycast ke SEMUA objek solid lantai yang sedang tampil (1..curFloor)
      // supaya pelat lantai & dinding lantai atas memblokir sinar agar TIDAK tembus ke lantai bawah!
      const visibleSolids = [];
      for (let f = 1; f <= curFloor; f += 1) {
        if (eng.floorGroups[f]?.visible) {
          visibleSolids.push(...eng.solidMeshesByFloor[f]);
        }
      }

      const hits = raycaster.intersectObjects(visibleSolids, false);
      if (hits.length === 0) return null;

      const hit = hits[0];
      // Abaikan jika permukaan pertama yang terkena justru milik lantai bawah (misal lewat lubang void)
      if (hit.object.userData.floor !== curFloor) {
        return null;
      }

      const floorBaseY = (curFloor - 1) * FLOOR_HEIGHT;
      const worldNormal = hit.face
        ? hit.face.normal
            .clone()
            .transformDirection(hit.object.matrixWorld)
            .normalize()
        : new THREE.Vector3(0, 1, 0);

      // Geser titik uji sedikit mengikuti arah normal permukaan yang diklik:
      // - Jika klik dinding bagian DALAM ruangan -> normal mengarah masuk ke dalam poligon ruangan!
      // - Jika klik dinding bagian LUAR gedung / sisi lorong -> normal mengarah keluar poligon ruangan!
      // - Jika klik lantai / meja / kursi di dalam ruangan -> tetap berada di dalam poligon ruangan!
      const probes = [
        hit.point.clone().addScaledVector(worldNormal, 0.24),
        hit.point.clone().addScaledVector(worldNormal, 0.05),
      ];

      const floorRooms = ROOMS_3D_META.filter((m) => m.floor === curFloor);
      for (const p of probes) {
        if (p.y < floorBaseY - 0.18 || p.y > floorBaseY + FLOOR_HEIGHT + 0.15) {
          continue;
        }
        for (const meta of floorRooms) {
          if (pointInPolygonXZ(p.x, p.z, meta.polyXZ)) {
            return meta;
          }
        }
      }

      return null;
    };

    let lastHoverCheck = 0;
    let isPointerDragging = false;

    const onPointerMove = (ev) => {
      if (ev.pointerType === "touch" || isPointerDragging) return;
      const now = performance.now();
      if (now - lastHoverCheck < 75) return;
      lastHoverCheck = now;

      const hitMeta = detectRoomAtEvent(ev);
      eng.hoveredSlug = hitMeta ? hitMeta.slug : null;
      renderer.domElement.style.cursor = hitMeta ? "pointer" : "grab";
    };

    const onPointerDown = (ev) => {
      isPointerDragging = true;
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev) => {
      isPointerDragging = false;
      const dist = Math.hypot(
        ev.clientX - pointerDownPos.x,
        ev.clientY - pointerDownPos.y,
      );
      if (dist > 6) return;

      const hitMeta = detectRoomAtEvent(ev);
      if (!hitMeta) return; // Klik area kosong / lorong / luar tidak memicu lantai bawah

      if (selectedSlugRef.current === hitMeta.slug) {
        if (onSelectRoomRef.current) {
          onSelectRoomRef.current(null, { keepFloor: true });
        }
      } else if (onSelectRoomRef.current) {
        onSelectRoomRef.current(hitMeta);
      }
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 480;
      const asp = w / h;
      camera.left = (-BASE_FRUSTUM_SIZE * asp) / 2;
      camera.right = (BASE_FRUSTUM_SIZE * asp) / 2;
      camera.top = BASE_FRUSTUM_SIZE / 2;
      camera.bottom = -BASE_FRUSTUM_SIZE / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    let animId = null;
    let isInViewport = true;
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();
    const prevTargetVec = new THREE.Vector3();
    const deltaMoveVec = new THREE.Vector3();
    const desiredCamPosVec = new THREE.Vector3();

    const animate = () => {
      if (!isInViewport || document.hidden) {
        animId = null;
        return;
      }
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      if (eng.isAnimatingCamera) {
        const smooth = 1 - Math.exp(-8.5 * dt);
        prevTargetVec.copy(controls.target);
        controls.target.lerp(eng.goalTarget, smooth);
        deltaMoveVec.copy(controls.target).sub(prevTargetVec);
        camera.position.add(deltaMoveVec);

        desiredCamPosVec.copy(controls.target).add(ISO_CAMERA_OFFSET);
        camera.position.lerp(desiredCamPosVec, smooth);

        camera.zoom = THREE.MathUtils.lerp(camera.zoom, eng.goalZoom, smooth);
        camera.updateProjectionMatrix();

        if (
          controls.target.distanceTo(eng.goalTarget) < 0.02 &&
          Math.abs(camera.zoom - eng.goalZoom) < 0.01
        ) {
          controls.target.copy(eng.goalTarget);
          camera.zoom = eng.goalZoom;
          camera.updateProjectionMatrix();
          eng.isAnimatingCamera = false;
        }
      }

      // Highlight pad ruangan aktif & hover
      Object.entries(eng.padMeshes).forEach(([slug, mesh]) => {
        const isSelected = eng.activeSlug === slug;
        const isHovered = eng.hoveredSlug === slug;
        if (isSelected) {
          mesh.material.opacity = 0.36 + 0.12 * Math.sin(t * 4.0);
        } else if (isHovered) {
          mesh.material.opacity = 0.24;
        } else {
          mesh.material.opacity = 0.0;
        }
      });

      controls.update();
      renderer.render(scene, camera);

      // Proyeksikan SEMUA pin ruangan pada lantai aktif (60 FPS langsung lewat DOM ref)
      const halfW = (container.clientWidth || 800) / 2;
      const halfH = (container.clientHeight || 480) / 2;
      const curFl = activeFloorRef.current;

      ROOMS_3D_META.forEach((meta) => {
        const el = pinElsRef.current[meta.slug];
        if (!el) return;
        if (meta.floor !== curFl) {
          el.style.display = "none";
          return;
        }
        const anchor = eng.pinAnchors[meta.slug];
        if (!anchor) return;
        projVec.copy(anchor).project(camera);
        const px = projVec.x * halfW + halfW;
        const py = -projVec.y * halfH + halfH;
        const outOfBounds =
          projVec.z > 1 ||
          px < -50 ||
          px > halfW * 2 + 50 ||
          py < -30 ||
          py > halfH * 2 + 40;
        el.style.display = outOfBounds ? "none" : "block";
        if (!outOfBounds) {
          el.style.transform = `translate(-50%, -100%) translate(${px}px, ${py}px)`;
        }
      });
    };

    const startLoop = () => {
      if (animId === null && isInViewport && !document.hidden) {
        clock.getDelta();
        animate();
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isInViewport = entry.isIntersecting;
        if (isInViewport) {
          startLoop();
        } else if (animId !== null) {
          cancelAnimationFrame(animId);
          animId = null;
        }
      },
      { threshold: 0.02 },
    );
    observer.observe(container);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        startLoop();
      } else if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    startLoop();

    return () => {
      cancelled = true;
      if (animId !== null) cancelAnimationFrame(animId);
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  /* ===== SINKRON TEMA BACKGROUND ===== */
  useEffect(() => {
    const eng = engineRef.current;
    if (eng.scene) {
      eng.scene.background = new THREE.Color(isDark ? "#0d1622" : "#182635");
    }
  }, [isDark]);

  /* ===== POTONG LANTAI + PANGKAS DINDING ATAS PADA LANTAI AKTIF (SESUAI GAMBAR 2) ===== */
  useEffect(() => {
    const eng = engineRef.current;
    const vTmp = new THREE.Vector3();

    [1, 2, 3].forEach((fl) => {
      if (eng.floorGroups[fl]) {
        eng.floorGroups[fl].visible = fl <= activeFloor;
      }

      const records = eng.wallRecordsByFloor[fl] || [];
      const isTopViewedFloor = fl === activeFloor;
      const floorBaseY = (fl - 1) * FLOOR_HEIGHT;
      const maxWallY = floorBaseY + CUTAWAY_WALL_REL_HEIGHT;

      records.forEach(({ mesh, isCap, origArray }) => {
        const posAttr = mesh.geometry.attributes.position;
        const arr = posAttr.array;

        if (!isTopViewedFloor) {
          // Lantai penyangga di bawahnya tetap tinggi penuh (2.80m) agar lantai atas tidak melayang
          arr.set(origArray);
        } else if (isCap) {
          // Turunkan topi list putih tepat ke atas dinding yang sudah dipangkas
          let origMaxY = -Infinity;
          for (let i = 0; i < origArray.length; i += 3) {
            vTmp.set(origArray[i], origArray[i + 1], origArray[i + 2]);
            mesh.localToWorld(vTmp);
            if (vTmp.y > origMaxY) origMaxY = vTmp.y;
          }
          const shiftDown = Math.max(0, origMaxY - (maxWallY + 0.04));
          for (let i = 0; i < origArray.length; i += 3) {
            vTmp.set(origArray[i], origArray[i + 1], origArray[i + 2]);
            mesh.localToWorld(vTmp);
            vTmp.y -= shiftDown;
            mesh.worldToLocal(vTmp);
            arr[i] = vTmp.x;
            arr[i + 1] = vTmp.y;
            arr[i + 2] = vTmp.z;
          }
        } else {
          // Pangkas bagian atas dinding lantai aktif ke garis biru (sedikit di atas kusen pintu)
          for (let i = 0; i < origArray.length; i += 3) {
            vTmp.set(origArray[i], origArray[i + 1], origArray[i + 2]);
            mesh.localToWorld(vTmp);
            if (vTmp.y > maxWallY) {
              vTmp.y = maxWallY;
            }
            mesh.worldToLocal(vTmp);
            arr[i] = vTmp.x;
            arr[i + 1] = vTmp.y;
            arr[i + 2] = vTmp.z;
          }
        }

        posAttr.needsUpdate = true;
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
      });
    });
  }, [activeFloor, loading]);

  /* ===== AUTO-FOCUS ISOMETRIK SAAT RUANGAN DIPILIH / ZOOM OUT SAAT DILEPAS ===== */
  useEffect(() => {
    const eng = engineRef.current;
    if (!selectedRoom) {
      eng.activeSlug = null;
      eng.goalTarget.copy(DEFAULT_TARGET);
      eng.goalZoom = 1.0;
      eng.isAnimatingCamera = true;
      return;
    }

    const meta = findRoom3DMeta(selectedRoom.nama_ruangan);
    if (!meta) {
      eng.activeSlug = null;
      eng.goalTarget.copy(DEFAULT_TARGET);
      eng.goalZoom = 1.05;
      eng.isAnimatingCamera = true;
      return;
    }

    eng.activeSlug = meta.slug;

    const padMesh = eng.padMeshes[meta.slug];
    let targetCenter;
    if (padMesh) {
      const box = new THREE.Box3().setFromObject(padMesh);
      targetCenter = new THREE.Vector3();
      box.getCenter(targetCenter);
      targetCenter.y += 0.65;
    } else {
      targetCenter = new THREE.Vector3(...meta.targetThree);
    }

    eng.goalTarget.copy(targetCenter);
    eng.goalZoom = meta.zoom || 2.15;
    eng.isAnimatingCamera = true;
  }, [selectedRoom, loading]);

  /* ===== WARNA HIGHLIGHT PAD MENGIKUTI STATUS RUANGAN ===== */
  useEffect(() => {
    const eng = engineRef.current;
    ROOMS_3D_META.forEach((meta) => {
      const padMesh = eng.padMeshes[meta.slug];
      if (!padMesh) return;
      const st = roomStatusBySlug[meta.slug];
      if (st?.status === "digunakan") {
        padMesh.material.color.setHex(0xef4444);
      } else if (st?.status === "tersedia") {
        padMesh.material.color.setHex(0x10b981);
      } else {
        padMesh.material.color.setHex(0x3b82f6);
      }
    });
  }, [roomStatusBySlug, loading]);

  const handleResetOverview = () => {
    const eng = engineRef.current;
    if (onChangeFloor) onChangeFloor(3);
    eng.activeSlug = null;
    eng.goalTarget.copy(DEFAULT_TARGET);
    eng.goalZoom = 1.0;
    eng.isAnimatingCamera = true;
    if (onSelectRoomRef.current) {
      onSelectRoomRef.current(null, { keepFloor: false });
    }
  };

  const handleManualZoom = (factor) => {
    const eng = engineRef.current;
    if (!eng.camera) return;
    eng.isAnimatingCamera = false;
    eng.camera.zoom = THREE.MathUtils.clamp(
      eng.camera.zoom * factor,
      0.65,
      4.5,
    );
    eng.camera.updateProjectionMatrix();
  };

  return (
    <div className="space-y-3">
      {/* ===== BAR KONTROL LANTAI (PROJECT ZOMBOID CUTAWAY) & KAMERA ===== */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`mr-1 text-xs font-bold tracking-wide uppercase ${
              isDark ? "text-slate-400" : "text-slate-600"
            }`}
          >
            Potong Lantai:
          </span>
          {[1, 2, 3].map((fl) => {
            const active = activeFloor === fl;
            return (
              <button
                key={fl}
                type="button"
                onClick={() => onChangeFloor && onChangeFloor(fl)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-blue-600 text-white shadow-md shadow-blue-900/40"
                    : isDark
                      ? "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/15"
                      : "border border-slate-300/80 bg-white/80 text-slate-700 hover:bg-slate-200/70"
                }`}
              >
                🏢 Lantai {fl}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`inline-flex items-center overflow-hidden rounded-xl border ${
              isDark
                ? "border-white/15 bg-white/5 text-slate-200"
                : "border-slate-300/80 bg-white/80 text-slate-800"
            }`}
          >
            <button
              type="button"
              onClick={() => handleManualZoom(0.82)}
              title="Perkecil"
              className="px-3 py-1.5 text-sm font-bold transition hover:bg-blue-600 hover:text-white"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => handleManualZoom(1.22)}
              title="Perbesar"
              className="border-l border-white/10 px-3 py-1.5 text-sm font-bold transition hover:bg-blue-600 hover:text-white"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetOverview}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              isDark
                ? "border-blue-400/30 bg-blue-500/15 text-blue-300 hover:bg-blue-600 hover:text-white"
                : "border-blue-500/30 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white"
            }`}
          >
            ↺ Gedung Utuh (3 Lt)
          </button>
        </div>
      </div>

      {/* ===== KANVAS 3D ISOMETRIK ===== */}
      <div className="relative h-[460px] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#0d1622] shadow-inner sm:h-[520px]">
        <div ref={mountRef} className="h-full w-full" />

        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0d1622]/85 backdrop-blur-sm">
            <div className="h-9 w-9 animate-spin rounded-full border-3 border-blue-500 border-t-transparent" />
            <p className="mt-3 text-xs font-semibold text-slate-300">
              Memuat model gedung 3D isometrik...
            </p>
          </div>
        )}

        {/* Badge Info Lantai Aktif */}
        <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-xl border border-white/15 bg-slate-950/75 px-3 py-1.5 text-xs font-semibold text-slate-200 backdrop-blur-md">
          Menampilkan:{" "}
          <strong className="text-blue-300">
            Lantai 1{activeFloor > 1 ? ` – ${activeFloor}` : ""}
          </strong>
          {activeFloor < 3 && (
            <span className="ml-1.5 text-[11px] text-slate-400">
              (Lt {activeFloor + 1}
              {activeFloor === 1 ? "–3" : ""} disembunyikan)
            </span>
          )}
        </div>

        {/* Petunjuk Singkat Kontrol */}
        <div className="pointer-events-none absolute right-3 bottom-3 z-20 hidden rounded-xl border border-white/10 bg-slate-950/70 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md sm:block">
          Klik lantai/dinding ruangan untuk zoom • Klik lagi untuk zoom out •
          Geser: Klik Kiri
        </div>

        {unmappedNotice && selectedRoom && (
          <div className="absolute bottom-3 left-3 z-20 max-w-xs rounded-xl border border-amber-400/35 bg-slate-950/85 px-3.5 py-2 text-xs text-amber-200 backdrop-blur-md">
            📌 Posisi spesifik <strong>{selectedRoom.nama_ruangan}</strong>{" "}
            belum ditandai di denah 3D — menampilkan Lantai {activeFloor}.
          </div>
        )}

        {/* ===== SEMUA PIN TANDA RUANGAN PADA LANTAI AKTIF (SELALU TAMPIL & BISA DIKLIK) ===== */}
        {!loading &&
          ROOMS_3D_META.map((meta) => {
            const isSelected = matchedMeta?.slug === meta.slug;
            const st = roomStatusBySlug[meta.slug];
            const isUsed = st?.status === "digunakan";
            const isAvail = st?.status === "tersedia";

            return (
              <div
                key={meta.slug}
                ref={(el) => {
                  if (el) pinElsRef.current[meta.slug] = el;
                }}
                style={{ left: 0, top: 0, display: "none" }}
                className={`absolute select-none ${
                  isSelected ? "z-20" : "z-10"
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerRoomToggle(meta);
                  }}
                  className="group flex cursor-pointer flex-col items-center focus:outline-none"
                >
                  <div
                    className={`rounded-xl border text-center backdrop-blur-md transition-all duration-150 ${
                      isSelected
                        ? "scale-105 border-blue-400 bg-slate-950/95 px-3.5 py-1.5 shadow-xl shadow-blue-950/60 ring-2 ring-blue-400/40"
                        : "border-white/20 bg-slate-950/80 px-2.5 py-1 shadow-md hover:scale-105 hover:border-blue-400/70 hover:bg-slate-900/95"
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          isUsed
                            ? "bg-red-400"
                            : isAvail
                              ? "bg-emerald-400"
                              : "bg-blue-400"
                        }`}
                      />
                      <span
                        className={`font-extrabold whitespace-nowrap text-white ${
                          isSelected ? "text-xs" : "text-[11px]"
                        }`}
                      >
                        {meta.display}
                      </span>
                    </div>

                    {isSelected && (
                      <p className="mt-0.5 text-[10px] font-medium whitespace-nowrap text-slate-300">
                        Lantai {meta.floor}
                        {st && (
                          <span
                            className={`ml-1.5 font-bold ${
                              isUsed ? "text-red-400" : "text-emerald-400"
                            }`}
                          >
                            •{" "}
                            {isUsed
                              ? st.camera_live
                                ? `Digunakan (${st.people_count} org)`
                                : "Digunakan"
                              : "Tersedia"}
                          </span>
                        )}
                      </p>
                    )}
                  </div>

                  <div
                    className={`w-0.5 transition-all ${
                      isSelected
                        ? "h-3 bg-blue-400"
                        : "h-2 bg-white/50 group-hover:bg-blue-400"
                    }`}
                  />
                  <div
                    className={`rounded-full transition-all ${
                      isSelected
                        ? "h-2.5 w-2.5 bg-blue-400 ring-4 ring-blue-500/35"
                        : "h-1.5 w-1.5 bg-white/80 group-hover:bg-blue-400"
                    }`}
                  />
                </button>
              </div>
            );
          })}
      </div>

      {/* ===== DAFTAR CARD KECIL RUANGAN (HIJAU = KOSONG, MERAH = ADA ORANG) ===== */}
      <div className="space-y-2 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`text-xs font-semibold ${
              isDark ? "text-slate-400" : "text-slate-600"
            }`}
          >
            Lompat ke ruangan:
          </span>
          <div
            className={`flex items-center gap-3 text-[11px] font-semibold ${
              isDark ? "text-slate-300" : "text-slate-600"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Kosong
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              Ada Orang
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ROOMS_3D_META.map((meta) => {
            const isCurrent = matchedMeta?.slug === meta.slug;
            const st = roomStatusBySlug[meta.slug];
            const isUsed = st?.status === "digunakan";
            const isAvail = st?.status === "tersedia";

            let colorClasses = isDark
              ? "border-white/10 bg-white/5 text-slate-300 hover:border-blue-400/40 hover:bg-blue-500/15"
              : "border-slate-300/70 bg-white/75 text-slate-700 hover:border-blue-400 hover:bg-blue-50";

            if (isUsed) {
              colorClasses = isDark
                ? "border-red-500/45 bg-red-500/20 text-red-200 hover:bg-red-500/35"
                : "border-red-400/80 bg-red-100 text-red-800 hover:bg-red-200/80";
            } else if (isAvail) {
              colorClasses = isDark
                ? "border-emerald-500/45 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/35"
                : "border-emerald-400/80 bg-emerald-100 text-emerald-800 hover:bg-emerald-200/80";
            }

            const activeRing = isCurrent
              ? isUsed
                ? "ring-2 ring-red-400 shadow-sm"
                : isAvail
                  ? "ring-2 ring-emerald-400 shadow-sm"
                  : "ring-2 ring-blue-400 shadow-sm"
              : "";

            return (
              <button
                key={meta.slug}
                type="button"
                onClick={() => triggerRoomToggle(meta)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${colorClasses} ${activeRing}`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isUsed
                      ? "bg-red-400"
                      : isAvail
                        ? "bg-emerald-400"
                        : "bg-slate-400"
                  }`}
                />
                <span>{meta.display}</span>
                <span className="opacity-70">(Lt {meta.floor})</span>
                {isUsed && st?.camera_live && (
                  <span className="ml-0.5 rounded bg-red-500/25 px-1 text-[10px] font-bold">
                    {st.people_count} org
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
