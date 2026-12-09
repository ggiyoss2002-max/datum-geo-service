/* =========================================================
   Интерактивный 3D-рельеф в блоке «О компании» (Three.js)
   - фон прозрачный, поэтому рельеф сливается с секцией;
   - при наведении: рельеф наклоняется к курсору, под курсором
     поднимается «волна», кольцо и подпись с координатами и высотой;
   - по рельефу медленно проходит полоса «сканера»;
   - геодезические пункты T1–T4 с отметками высот.
   Пока Three.js не загрузился (или нет WebGL), видна картинка.
   ========================================================= */
/* Подключается обычным <script>, не модулем: так рельеф работает и при открытии index.html двойным кликом
   (file://), где браузер блокирует модули. Three.js грузится через import() по карте адресов (importmap) в index.html. */
(() => {
const box = document.querySelector(".terrain");

if (box) {
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    start().catch((err) => console.warn("terrain:", err));
  }, { rootMargin: "400px 0px" });
  io.observe(box);
}

/* ---------- Форма рельефа ---------- */
const BASE = -0.38;          // низ белого «основания»
const STEPS = 7;             // сколько горизонталей-террас
const HILLS = [              // x, z, высота, ширина
  [1.6, -0.5, 1.55, 1.0],
  [-0.7, 0.2, 0.95, 1.2],
  [3.0, 0.8, 0.75, 0.8],
  [-2.7, -0.9, 0.6, 0.9],
  [-1.9, 1.5, 0.45, 0.8],
  [0.8, 1.8, 0.5, 0.9],
];
const MAX_YAW = 0.26;        // самый сильный поворот рельефа (покачивание + курсор)
const PINS = [[1.6, -0.5], [-0.7, 0.2], [3.0, 0.8], [-2.7, -0.9]];

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// > 0 внутри «острова», 0 на краю
function blob(x, z) {
  const nx = x / 4.5, nz = z / 2.9;
  const a = Math.atan2(nz, nx);
  const edge = 1 + 0.09 * Math.sin(3 * a + 0.7) + 0.06 * Math.sin(5 * a + 2.1) + 0.035 * Math.sin(9 * a);
  return 1 - Math.hypot(nx, nz) / edge;
}
function rawHeight(x, z) {
  let h = 0;
  for (const [cx, cz, A, s] of HILLS) h += A * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));
  return 1.25 * h + 0.08 * Math.sin(x * 1.7 + z * 0.9) * Math.cos(z * 1.3 - x * 0.4);
}
function terrace(h) {
  const f = h * STEPS, i = Math.floor(f);
  return (i + smooth(0.55, 1, f - i)) / STEPS;
}
function heightAt(x, z) {
  const m = blob(x, z);
  if (m <= 0) return BASE;
  const top = terrace(Math.max(0, rawHeight(x, z)) * (0.25 + 0.75 * smooth(0, 0.45, m))) + 0.04;
  return BASE + (top - BASE) * smooth(0, 0.035, m);
}

/* ---------- Подписи: координаты и высоты ---------- */
const ORIGIN = { lat: 41.2995, lon: 69.2401 };   // Ташкент
const toLat = (z) => ORIGIN.lat - z * 0.0011;
const toLon = (x) => ORIGIN.lon + x * 0.0014;
const toH = (y) => 440 + y * 32;                 // условная отметка, м
const unit = () => (document.documentElement.lang === "uz" ? "m" : "м");
const num = (v) => v.toFixed(1).replace(".", ",");
function dms(v) {
  const d = Math.floor(v), mFull = (v - d) * 60, m = Math.floor(mFull), s = Math.round((mFull - m) * 60);
  return `${d}°${String(m).padStart(2, "0")}′${String(s).padStart(2, "0")}″`;
}

async function start() {
  const THREE = await import("three");
  const { RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js");

  const canvas = box.querySelector(".terrain__canvas");
  const labelsBox = box.querySelector(".terrain__labels");
  const probe = box.querySelector(".terrain__probe");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch { return; } // нет WebGL — остаётся картинка
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;   // не выбеливает красный
  renderer.toneMappingExposure = 0.85;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(28, 1.5, 0.1, 100);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xe9e9ef, 0.3));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(-6, 8, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 14;
  sun.shadow.blurSamples = 20;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 1, far: 30 });
  scene.add(sun);

  const group = new THREE.Group();
  scene.add(group);

  /* --- геометрия рельефа ---
     Сетка из колец, повторяющих контур «острова» (а не квадратная): так край получается
     гладким. У края кольца идут гуще, чтобы скругление белого основания было ровным. */
  const SEG = 640;                                  // точек на кольце
  const ms = [];                                    // m = blob: 1 в центре, 0 на краю
  for (let j = 1; j <= 150; j++) ms.push(1 - 0.94 * j / 150);       // 1 → 0.06
  for (let j = 1; j <= 36; j++) ms.push(0.06 * (1 - j / 36));       // 0.06 → 0 (край)
  const edgeR = (a) => 1 + 0.09 * Math.sin(3 * a + 0.7) + 0.06 * Math.sin(5 * a + 2.1) + 0.035 * Math.sin(9 * a);
  const count = 1 + ms.length * SEG;
  const xyz = new Float32Array(count * 3);          // точка 0 — центр
  ms.forEach((m, k) => {
    for (let s = 0; s < SEG; s++) {
      const a = (s / SEG) * Math.PI * 2, r = (1 - m) * edgeR(a);
      xyz.set([4.5 * r * Math.cos(a), 0, 2.9 * r * Math.sin(a)], (1 + k * SEG + s) * 3);
    }
  });
  const at = (k, s) => 1 + k * SEG + (s % SEG);
  const tris = [];
  for (let s = 0; s < SEG; s++) tris.push(0, at(0, s + 1), at(0, s));
  for (let k = 0; k < ms.length - 1; k++) {
    for (let s = 0; s < SEG; s++) {
      const a = at(k, s), b = at(k, s + 1), c = at(k + 1, s), d = at(k + 1, s + 1);
      tris.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(xyz, 3));
  geo.setIndex(tris);
  const pos = geo.attributes.position;
  const colors = new Float32Array(count * 3);
  const mask = new Float32Array(count).fill(1);
  const white = new THREE.Color(0xf4f4f6), red = new THREE.Color(0xfe0028), deep = new THREE.Color(0x9a001a), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const y = i >= count - SEG ? BASE : heightAt(pos.getX(i), pos.getZ(i));   // крайнее кольцо — ровно низ основания
    pos.setY(i, y);
    const t = Math.max(0, y) / 1.8;
    c.copy(white).lerp(red, smooth(0.03, 0.2, t)).lerp(deep, smooth(0.32, 0.95, t) * 0.85);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aMask", new THREE.BufferAttribute(mask, 1));
  geo.computeVertexNormals();

  const uniforms = {
    uHit: { value: new THREE.Vector2(99, 99) },
    uStrength: { value: 0 },
    uScan: { value: -9 },
  };
  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.34, metalness: 0, clearcoat: 0.75, clearcoatRoughness: 0.08, envMapIntensity: 0.32,
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float aMask; uniform vec2 uHit; uniform float uStrength;
        varying float vMask; varying float vH; varying vec2 vP;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec2 dd = position.xz - uHit;
        transformed.y += uStrength * exp(-dot(dd, dd) / 0.55) * 0.3 * aMask * step(0.0, position.y);
        vMask = aMask; vH = transformed.y; vP = position.xz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform vec2 uHit; uniform float uStrength; uniform float uScan;
        varying float vMask; varying float vH; varying vec2 vP;`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        if (vMask < 0.5) discard;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float lv = vH * ${STEPS.toFixed(1)};
        float d = abs(fract(lv) - 0.5) / max(fwidth(lv) * 0.8, 1e-4);
        float contour = (1.0 - clamp(d, 0.0, 1.0)) * step(0.1, vH);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), contour * 0.45);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float rr = length(vP - uHit);
        float ring = (1.0 - smoothstep(0.0, 0.03, abs(rr - 0.42))) + 0.5 * (1.0 - smoothstep(0.0, 0.02, abs(rr - 0.8)));
        float scan = exp(-pow((vP.x - uScan) / 0.09, 2.0)) * step(0.0, vH);
        totalEmissiveRadiance += vec3(1.0, 0.95, 0.95) * ring * uStrength * 0.8 + vec3(1.0, 0.9, 0.92) * scan * 0.22;`);
  };
  const terrain = new THREE.Mesh(geo, mat);
  terrain.castShadow = true;
  group.add(terrain);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.12 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.15;
  ground.receiveShadow = true;
  scene.add(ground);

  /* --- геодезические пункты --- */
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xfe0028, emissive: 0xfe0028, emissiveIntensity: 0.35, roughness: 0.3 });
  const stemMat = new THREE.MeshBasicMaterial({ color: 0xfe0028 });
  const pins = PINS.map(([x, z], i) => {
    const y = heightAt(x, z);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.75, 6), stemMat);
    stem.position.set(x, y + 0.375, z);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), pinMat);
    head.position.set(x, y + 0.78, z);
    group.add(stem, head);
    const el = document.createElement("span");
    el.className = "pin-label";
    labelsBox.append(el);
    return { head, baseY: y + 0.78, y, el, phase: i * 1.3 };
  });
  const setPinTexts = () => pins.forEach((p, i) => { p.el.innerHTML = `<b>T${i + 1}</b>${num(toH(p.y))} ${unit()}`; });
  setPinTexts();
  new MutationObserver(setPinTexts).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  /* --- размер и камера --- */
  function resize() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // отодвигаем камеру, пока весь контур (при самом сильном повороте) не влезет в блок с запасом
    const outline = [], p = new THREE.Vector3();
    for (let s = 0; s < 96; s++) {
      const a = (s / 96) * Math.PI * 2, r = edgeR(a) * 1.01;
      outline.push([4.5 * r * Math.cos(a), 2.9 * r * Math.sin(a)]);
    }
    const fits = () => {
      camera.updateMatrixWorld();
      for (const yaw of [-MAX_YAW, MAX_YAW]) {
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        for (const [x, z] of outline) for (const y of [BASE, 0.1]) {
          p.set(x * cy + z * sy, y, -x * sy + z * cy).project(camera);
          if (Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.95) return false;
        }
      }
      return true;
    };
    for (let k = 0.9; k < 3; k += 0.02) {
      camera.position.set(0, 6.1 * k, 11.8 * k);
      camera.lookAt(0, 0.15, 0);
      if (fits()) break;
    }
  }
  new ResizeObserver(resize).observe(box);
  resize();

  /* --- курсор --- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  let pointer = null, strengthTarget = 0;
  function onPointer(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width };
    tilt.tx = ndc.x; tilt.ty = ndc.y;
  }
  canvas.addEventListener("pointermove", onPointer);
  canvas.addEventListener("pointerdown", onPointer);
  canvas.addEventListener("pointerleave", () => { pointer = null; tilt.tx = 0; tilt.ty = 0; });

  const local = new THREE.Vector3();
  function pick() {
    if (!pointer) { strengthTarget = 0; probe.classList.remove("is-on"); return; }
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(terrain)[0];
    if (hit) {
      local.copy(hit.point); terrain.worldToLocal(local);
    }
    if (!hit || blob(local.x, local.z) <= 0.01) {
      strengthTarget = 0; probe.classList.remove("is-on"); box.classList.remove("is-probing"); return;
    }
    uniforms.uHit.value.set(local.x, local.z);
    strengthTarget = 1;
    probe.innerHTML = `<span>N ${dms(toLat(local.z))}</span><span>E ${dms(toLon(local.x))}</span><b>H ${num(toH(heightAt(local.x, local.z)))} ${unit()}</b>`;
    const flip = pointer.x > pointer.w * 0.62;
    probe.style.transform = `translate(${pointer.x}px, ${pointer.y}px) translate(${flip ? "calc(-100% - 18px)" : "18px"}, -50%)`;
    probe.classList.add("is-on");
    box.classList.add("is-probing");
  }

  /* --- цикл отрисовки: только когда блок на экране --- */
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }).observe(box);
  const v = new THREE.Vector3();
  let raf = 0, last = performance.now(), clock = 0;

  function loop() {
    if (raf) return;
    raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;

    pick();
    uniforms.uStrength.value += (strengthTarget - uniforms.uStrength.value) * Math.min(1, dt * 6);
    tilt.x += (tilt.tx - tilt.x) * Math.min(1, dt * 3);
    tilt.y += (tilt.ty - tilt.y) * Math.min(1, dt * 3);
    const idle = reduce ? 0 : Math.sin(clock * 0.25) * 0.08;
    group.rotation.y = idle + tilt.x * 0.18;           // в сумме не больше MAX_YAW
    group.rotation.x = -tilt.y * 0.07;
    uniforms.uScan.value = reduce ? -9 : ((clock * 0.9) % 14) - 7;
    pins.forEach((p) => { p.head.position.y = p.baseY + (reduce ? 0 : Math.sin(clock * 1.6 + p.phase) * 0.04); });

    renderer.render(scene, camera);

    const w = box.clientWidth, h = box.clientHeight;
    group.updateMatrixWorld();
    pins.forEach((p) => {
      v.copy(p.head.position).applyMatrix4(group.matrixWorld).project(camera);
      p.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, calc(-100% - 12px))`;
    });

    if (!box.classList.contains("is-3d")) box.classList.add("is-3d");
    if (visible && !document.hidden) loop();
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && visible) loop(); });
  loop();
}
})();
