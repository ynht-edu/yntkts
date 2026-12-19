// Moving accents shared by the site pages: the dive journey line and a wireframe backdrop.
// Each page picks its own backdrop motif, drawn thin and faint like the booklet's line drawings.
import * as THREE from "three";

const VERDIGRIS = 0x2f7d6d;
const BRASS = 0xb08d57;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// The four pages are four legs of one dive: each page's line starts where the previous one ended.
function depth(g) {
  return Math.sin(g * 5.2) * 12 + Math.sin(g * 1.7 + 1) * 16 + Math.sin(g * 0.9) * 8;
}

export function drawJourney(svg, { label, stage = 0, next = null }) {
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.style.backgroundImage = "none";

  const middle = height * 0.62;
  const points = [];
  for (let i = 0; i <= 120; i++) {
    const u = i / 120;
    points.push([u * width, middle + depth(stage + u)]);
  }
  const line = "M" + points.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join("L");
  const twin = "M" + points.map((p, i) => p[0].toFixed(1) + "," + (p[1] + 5 + 3 * Math.sin((stage * 120 + i) / 7)).toFixed(1)).join("L");

  let random = 7 + stage * 31;
  const nextRandom = () => (random = (random * 16807) % 2147483647) / 2147483647;

  let out = reduceMotion
    ? `<path d="${line}" fill="none" stroke="#2F7D6D" stroke-width="1.2" opacity=".55"/>`
    : `<path d="${line}" fill="none" stroke="#2F7D6D" stroke-width="1.2" opacity=".55" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" from="1" to="0" dur="2.6s" fill="freeze"/></path>`;
  out += `<path d="${twin}" fill="none" stroke="#B08D57" stroke-width="1" opacity=".6" stroke-dasharray="6 5"/>`;

  // the map grows along the dive: more points around each keyframe on later pages
  const step = Math.max(9, Math.round((120 * 70) / width));
  for (let i = 6, k = 0; i < points.length - 2; i += step, k++) {
    const [x, y] = points[i];
    const delay = (i / points.length) * 2.6;
    out += `<path class="kf" style="animation-delay:${delay.toFixed(2)}s;transform-origin:${x}px ${y}px" d="M${x},${y}l-5,-9h10z" fill="#FAFAF7" stroke="#2F7D6D" stroke-width="1"/>`;
    for (let j = 0; j < 1 + stage + (k % 2); j++) {
      const px = x + (nextRandom() - 0.5) * 44;
      const py = y - 10 - nextRandom() * (24 + stage * 6);
      const colour = ["#111A20", "#2F7D6D", "#2F7D6D", "#B08D57"][Math.floor(nextRandom() * 4)];
      out += `<circle class="kf" style="animation-delay:${(delay + 0.2 + nextRandom() * 0.6).toFixed(2)}s" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(1 + nextRandom()).toFixed(1)}" fill="${colour}"/>`;
    }
  }

  // loop closure back to the start of the dive, once the map has been seen from every side
  if (stage === 3) {
    const [x1, y1] = points[10], [x2, y2] = points[100];
    out += `<path class="kf" style="animation-delay:2.8s" d="M${x1},${y1 - 12}Q${(x1 + x2) / 2},${Math.min(y1, y2) - 70} ${x2},${y2 - 12}" fill="none" stroke="#B08D57" stroke-width="1" stroke-dasharray="3 4"/>`;
  }

  const bubbleAt = points[Math.round(120 * (0.45 + nextRandom() * 0.25))];
  for (let j = 0; j < 4; j++) {
    out += `<circle class="bub" style="animation-delay:${j * 1.2}s" cx="${bubbleAt[0] + (j % 2 ? 5 : -4)}" cy="${bubbleAt[1] - 8}" r="${2 + j}" fill="none" stroke="#2F7D6D" stroke-width="1"/>`;
  }
  out += `<text x="${points[8][0] + 6}" y="${points[8][1] + 24}" font-family="CMU Serif" font-style="italic" font-size="13" fill="#23655A">${label}</text>`;
  if (next) {
    const [x, y] = points[112];
    out += `<a href="${next.href}"><text x="${x}" y="${y + 24}" text-anchor="end" font-family="CMU Serif" font-style="italic" font-size="13" fill="#23655A" text-decoration="underline">${next.text} →</text></a>`;
  }
  svg.innerHTML = out;
}

function lines(points, material) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const object = new THREE.LineSegments(geometry, material);
  if (material.isLineDashedMaterial) object.computeLineDistances();
  return object;
}

function frustum(size) {
  const w = size * 0.6, h = size * 0.42, d = size;
  const corners = [new THREE.Vector3(-w, h, -d), new THREE.Vector3(w, h, -d), new THREE.Vector3(w, -h, -d), new THREE.Vector3(-w, -h, -d)];
  const apex = new THREE.Vector3();
  const segments = [];
  for (let i = 0; i < 4; i++) segments.push(apex, corners[i], corners[i], corners[(i + 1) % 4]);
  return segments;
}

// stereo pair gliding over a moving seabed mesh, with dashed rays down to it
function stereoMotif(group, teal, brass) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 6, 18, 12).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: VERDIGRIS, wireframe: true, transparent: true, opacity: 0.22 })
  );
  mesh.position.y = -1.6;
  group.add(mesh);
  const base = mesh.geometry.attributes.position.array.slice();

  const rig = new THREE.Group();
  for (const side of [-0.35, 0.35]) {
    const camera = lines(frustum(0.5), new THREE.LineBasicMaterial({ color: BRASS, transparent: true, opacity: 0.85 }));
    camera.position.x = side;
    camera.rotation.x = -1.0;
    rig.add(camera);
  }
  rig.position.y = 0.2;
  group.add(rig);

  const rays = lines([], brass);
  group.add(rays);

  return (t) => {
    const position = mesh.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      position.array[i * 3 + 1] = Math.sin(x * 0.9 + t * 0.6) * 0.18 + Math.cos(z * 1.1 + t * 0.4) * 0.14;
    }
    position.needsUpdate = true;
    rig.position.x = Math.sin(t * 0.25) * 2.6;
    rig.position.z = Math.cos(t * 0.18) * 0.8;
    const ends = [];
    for (const side of [-0.35, 0.35]) {
      const from = new THREE.Vector3(rig.position.x + side, rig.position.y - 0.3, rig.position.z);
      for (const offset of [-0.6, 0.5]) {
        ends.push(from, new THREE.Vector3(from.x + offset, -1.55, from.z - 0.9));
      }
    }
    rays.geometry.setFromPoints(ends);
    rays.computeLineDistances();
  };
}

// Sierpinski tetrahedron turning inside a dashed orbit
function tetraMotif(group, teal, brass) {
  const corners = [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, -1, -1), new THREE.Vector3(-1, 1, -1), new THREE.Vector3(-1, -1, 1)];
  const segments = [];
  function split(points, depth) {
    if (depth === 0) {
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) segments.push(points[i], points[j]);
      return;
    }
    for (let i = 0; i < 4; i++) {
      split(points.map((p) => p.clone().add(points[i]).multiplyScalar(0.5)), depth - 1);
    }
  }
  split(corners.map((p) => p.clone().multiplyScalar(1.3)), 2);
  const tetra = lines(segments, teal);
  group.add(tetra);

  const outline = [];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) outline.push(corners[i].clone().multiplyScalar(1.3), corners[j].clone().multiplyScalar(1.3));
  tetra.add(lines(outline, new THREE.LineBasicMaterial({ color: BRASS, transparent: true, opacity: 0.6 })));

  const ring = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2, b = ((i + 1) / 96) * Math.PI * 2;
    ring.push(new THREE.Vector3(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6), new THREE.Vector3(Math.cos(b) * 2.6, 0, Math.sin(b) * 2.6));
  }
  const orbit = lines(ring, brass);
  orbit.rotation.set(0.45, 0, -0.3);
  group.add(orbit);

  const probe = lines(frustum(0.4), new THREE.LineBasicMaterial({ color: BRASS, transparent: true, opacity: 0.9 }));
  orbit.add(probe);

  return (t) => {
    tetra.rotation.y = t * 0.15;
    tetra.rotation.x = Math.sin(t * 0.2) * 0.25;
    const a = t * 0.5;
    probe.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6);
    probe.lookAt(orbit.localToWorld(new THREE.Vector3(Math.cos(a - 0.1) * 2.6, 0, Math.sin(a - 0.1) * 2.6)));
  };
}

// sonar-like ring scans with spokes, the rings sweeping outward over the floor
function ringsMotif(group, teal, brass) {
  const floor = new THREE.Group();
  floor.rotation.x = -1.15;
  group.add(floor);

  const spokes = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    spokes.push(new THREE.Vector3(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0), new THREE.Vector3(Math.cos(a) * 3.6, Math.sin(a) * 3.6, 0));
  }
  floor.add(lines(spokes, new THREE.LineBasicMaterial({ color: VERDIGRIS, transparent: true, opacity: 0.14 })));

  const unit = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2, b = ((i + 1) / 96) * Math.PI * 2;
    unit.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0), new THREE.Vector3(Math.cos(b), Math.sin(b), 0));
  }
  const rings = [];
  for (let i = 0; i < 5; i++) {
    const material = new THREE.LineBasicMaterial({ color: i % 2 ? BRASS : VERDIGRIS, transparent: true, opacity: 0.3 });
    const ring = lines(unit, material);
    floor.add(ring);
    rings.push(ring);
  }

  const sweep = lines([new THREE.Vector3(0, 0, 0), new THREE.Vector3(3.6, 0, 0)], new THREE.LineBasicMaterial({ color: BRASS, transparent: true, opacity: 0.7 }));
  floor.add(sweep);

  return (t) => {
    rings.forEach((ring, i) => {
      const phase = (t * 0.12 + i / rings.length) % 1;
      ring.scale.setScalar(0.4 + phase * 3.2);
      ring.material.opacity = 0.35 * (1 - phase);
    });
    sweep.rotation.z = -t * 0.5;
  };
}

const MOTIFS = { stereo: stereoMotif, tetra: tetraMotif, rings: ringsMotif };

// place: where the motif sits on a two-column layout; narrow: where it sits once the page is one column.
// Both are fractions of the visible width and height, measured from the centre.
export function startBackdrop(canvas, motif, place = { x: 0.32, y: 0.18 }, narrow = { x: 0.25, y: 0.3 }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (error) {
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0, 11);

  const teal = new THREE.LineBasicMaterial({ color: VERDIGRIS, transparent: true, opacity: 0.32 });
  const brass = new THREE.LineDashedMaterial({ color: BRASS, dashSize: 0.22, gapSize: 0.16, transparent: true, opacity: 0.6 });
  const group = new THREE.Group();
  scene.add(group);
  const update = MOTIFS[motif](group, teal, brass);

  function resize() {
    const width = innerWidth, height = innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const visibleHeight = 2 * Math.tan(THREE.MathUtils.degToRad(20)) * 11;
    const visibleWidth = visibleHeight * camera.aspect;
    const twoColumns = width >= 820;
    const spot = twoColumns ? place : narrow;
    group.position.set(visibleWidth * spot.x, visibleHeight * spot.y, 0);
    group.scale.setScalar(Math.min(1, Math.max(0.55, width / 1280)));
  }
  resize();
  addEventListener("resize", resize);

  // the backdrop drifts slower than the page and leans toward the pointer
  const pointer = { x: 0, y: 0 };
  addEventListener("pointermove", (event) => {
    pointer.x = event.clientX / innerWidth - 0.5;
    pointer.y = event.clientY / innerHeight - 0.5;
  });
  const lean = { x: 0, y: 0 };
  const unitsPerPixel = () => (2 * Math.tan(THREE.MathUtils.degToRad(20)) * 11) / innerHeight;

  const clock = new THREE.Clock();
  function frame() {
    update(reduceMotion ? 4 : clock.getElapsedTime() * 0.6);
    lean.x += (pointer.x - lean.x) * 0.03;
    lean.y += (pointer.y - lean.y) * 0.03;
    camera.position.x = lean.x * 0.4;
    camera.position.y = -lean.y * 0.25 - scrollY * unitsPerPixel() * 0.15;
    camera.lookAt(0, camera.position.y, 0);
    renderer.render(scene, camera);
    if (!reduceMotion) requestAnimationFrame(frame);
  }
  frame();
}

// elements marked data-parallax="0.2" move against the scroll by that share of it
export function startParallax() {
  if (reduceMotion) return;
  const items = [...document.querySelectorAll("[data-parallax]")];
  let pending = false;
  function apply() {
    pending = false;
    for (const item of items) {
      item.style.translate = `0 ${(scrollY * Number(item.dataset.parallax)).toFixed(1)}px`;
    }
  }
  addEventListener("scroll", () => {
    if (!pending) {
      pending = true;
      requestAnimationFrame(apply);
    }
  }, { passive: true });
  apply();
}
