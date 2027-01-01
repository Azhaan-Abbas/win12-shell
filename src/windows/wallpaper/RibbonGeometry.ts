import * as THREE from "three";

export interface SculptedRibbonBand {
  id: string;
  cluster: "left" | "right";
  stackIndex: number;
  colorIndex: number;
  /** Clean-desktop base transform */
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  /** Parted-widgets target transform (frames left & right screen edges cleanly) */
  partPos: THREE.Vector3;
  partRot: THREE.Euler;
  scale: number;
  phase: number;
  geometry: THREE.BufferGeometry;
}

/**
 * Builds a true solid 3D extruded ribbon strip with beveled side edges
 * swept smoothly along a 3D CatmullRomCurve3 using parallel-transport (Bishop) frames
 * so sharp hairpin loops never pinch or flip normals.
 */
function buildSolidExtrudedRibbon(
  points: THREE.Vector3[],
  width: number,
  thickness: number,
  twistStart: number,
  twistEnd: number,
  lengthSegments = 160
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.5);

  // 12-point beveled-rectangle cross-section (gives thick glossy acrylic edges!)
  const hw = width * 0.5;
  const ht = thickness * 0.5;
  const bevel = Math.min(ht * 0.45, hw * 0.12);

  const profile: Array<[number, number]> = [
    [-hw + bevel, ht],
    [hw - bevel, ht],
    [hw, ht - bevel],
    [hw, -ht + bevel],
    [hw - bevel, -ht],
    [-hw + bevel, -ht],
    [-hw, -ht + bevel],
    [-hw, ht - bevel],
  ];
  const profileCount = profile.length;

  // Compute twist-free parallel-transport (Bishop) frames along the spline
  const tangents: THREE.Vector3[] = [];
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];

  for (let i = 0; i <= lengthSegments; i++) {
    tangents.push(curve.getTangentAt(i / lengthSegments).normalize());
  }

  // Initial normal perpendicular to tangents[0]
  const refUp = Math.abs(tangents[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const n0 = new THREE.Vector3().crossVectors(tangents[0], refUp).normalize();
  const b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  const q = new THREE.Quaternion();
  for (let i = 1; i <= lengthSegments; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i]);
    const nextN = normals[i - 1].clone().applyQuaternion(q).normalize();
    // Re-orthogonalize against tangent
    nextN.addScaledVector(tangents[i], -nextN.dot(tangents[i])).normalize();
    const nextB = new THREE.Vector3().crossVectors(tangents[i], nextN).normalize();
    normals.push(nextN);
    binormals.push(nextB);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lengthSegments; i++) {
    const u = i / lengthSegments;
    const pt = curve.getPointAt(u);

    // Smooth S-curve twist angle along ribbon length
    const smoothU = u * u * (3 - 2 * u);
    const angle = THREE.MathUtils.lerp(twistStart, twistEnd, smoothU);
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);

    const n = normals[i];
    const b = binormals[i];

    // Local rotated cross-section basis
    const right = new THREE.Vector3().addScaledVector(n, ca).addScaledVector(b, sa);
    const up = new THREE.Vector3().addScaledVector(n, -sa).addScaledVector(b, ca);

    // Very subtle width swell in the middle, clean ends
    const widthScale = 0.88 + 0.16 * Math.sin(u * Math.PI);

    for (let j = 0; j < profileCount; j++) {
      const [px, py] = profile[j];
      const vx = pt.x + right.x * (px * widthScale) + up.x * py;
      const vy = pt.y + right.y * (px * widthScale) + up.y * py;
      const vz = pt.z + right.z * (px * widthScale) + up.z * py;

      positions.push(vx, vy, vz);
      uvs.push(u, j / profileCount);
    }
  }

  // Side-wall & face quads around the closed profile loop
  for (let i = 0; i < lengthSegments; i++) {
    const rowA = i * profileCount;
    const rowB = (i + 1) * profileCount;
    for (let j = 0; j < profileCount; j++) {
      const nextJ = (j + 1) % profileCount;
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + nextJ;
      const d = rowA + nextJ;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates the iconic Avdan Windows 12 stacked 3D ribbon sculpture:
 * - Left Cluster (6 stacked bands): Wide sweeping horizontal U-turn arch cascading downward
 * - Right Cluster (7 stacked bands): Dramatic diagonal bottom-left -> top-right crest & swirling right loop
 */
export function createAvdanRibbonSculpture(): SculptedRibbonBand[] {
  const bands: SculptedRibbonBand[] = [];

  // 1. LEFT STACKED ARCH CLUSTER (6 parallel cascading bands)
  const leftCount = 6;
  for (let i = 0; i < leftCount; i++) {
    const t = i / (leftCount - 1); // 0 = top/front band, 1 = bottom/back band
    const s = 1.0 - t * 0.2;

    const pts = [
      new THREE.Vector3(-0.35 - t * 0.15, -1.65 - t * 0.18, -1.25 - t * 0.25),
      new THREE.Vector3(-1.35 * s, -0.55 - t * 0.22, -0.55 - t * 0.18),
      new THREE.Vector3(-2.55 * s, 0.32 - t * 0.32, 0.55 - t * 0.14),
      new THREE.Vector3(-1.85 * s, 1.48 - t * 0.28, 0.28 - t * 0.16),
      new THREE.Vector3(-0.45 * s, 1.52 - t * 0.24, -0.35 - t * 0.18),
      new THREE.Vector3(0.42 - t * 0.12, 0.45 - t * 0.25, -0.82 - t * 0.22),
      new THREE.Vector3(-0.65 - t * 0.1, -0.35 - t * 0.28, 0.48 - t * 0.15),
      new THREE.Vector3(-2.35 * s, 0.08 - t * 0.34, 0.92 - t * 0.12),
    ];

    const geom = buildSolidExtrudedRibbon(
      pts,
      0.42 - t * 0.03,
      0.048,
      -0.35 + t * 0.08,
      1.15 + t * 0.12,
      150
    );

    bands.push({
      id: `left-${i}`,
      cluster: "left",
      stackIndex: i,
      colorIndex: i,
      basePos: new THREE.Vector3(-0.28 + t * 0.12, -0.05 - t * 0.08, 0.1 - t * 0.16),
      baseRot: new THREE.Euler(0.08, 0.12, -0.04),
      // Parted state frames left edge cleanly like OIP(2).webp & WIn12-10-1.jpg
      partPos: new THREE.Vector3(-2.85 + t * 0.08, -0.1 - t * 0.08, 0.35 - t * 0.14),
      partRot: new THREE.Euler(0.14, 0.46, 0.06),
      scale: 1.0,
      phase: i * 0.55,
      geometry: geom,
    });
  }

  // 2. RIGHT / CENTER DIAGONAL CREST & SWIRL CLUSTER (7 parallel cascading bands)
  const rightCount = 7;
  for (let i = 0; i < rightCount; i++) {
    const t = i / (rightCount - 1); // 0 = outermost top-right crest, 1 = inner lower-left crest
    const spread = (t - 0.5) * 2.0;

    // Sweeps from bottom-left diagonally up to a dramatic hairpin crest at top-right,
    // then curves down into a wide glowing lower-right loop
    const pts = [
      new THREE.Vector3(-1.35 + t * 0.38, -2.15 + t * 0.25, -0.35 + t * 0.16),
      new THREE.Vector3(-0.45 + t * 0.32, -0.78 + t * 0.18, 0.65 + t * 0.12),
      new THREE.Vector3(0.45 + t * 0.28, 0.42 - t * 0.35, 1.05 - t * 0.08),
      new THREE.Vector3(1.52 - t * 0.42, 1.65 - t * 0.48, 0.42 + t * 0.12),
      new THREE.Vector3(2.22 - t * 0.38, 0.85 - t * 0.32, -0.45 + t * 0.1),
      new THREE.Vector3(2.38 - t * 0.32, -0.95 - t * 0.15, 0.15 - t * 0.08),
      new THREE.Vector3(1.18 - t * 0.28, -1.62 - t * 0.12, 0.72 - t * 0.12),
      new THREE.Vector3(0.32 - t * 0.22, -0.45 - t * 0.2, 0.22 - t * 0.16),
    ];

    const geom = buildSolidExtrudedRibbon(
      pts,
      0.46 - t * 0.025,
      0.052,
      0.42 - spread * 0.1,
      2.15 + spread * 0.15,
      170
    );

    bands.push({
      id: `right-${i}`,
      cluster: "right",
      stackIndex: i,
      colorIndex: i,
      basePos: new THREE.Vector3(0.18 - t * 0.14, 0.02 - t * 0.06, 0.22 - t * 0.12),
      baseRot: new THREE.Euler(-0.06, -0.14, 0.04),
      // Parted state frames right edge cleanly behind widgets
      partPos: new THREE.Vector3(2.85 - t * 0.1, 0.05 - t * 0.05, 0.3 - t * 0.12),
      partRot: new THREE.Euler(-0.1, -0.44, -0.08),
      scale: 1.02,
      phase: i * 0.48 + 1.2,
      geometry: geom,
    });
  }

  return bands;
}
