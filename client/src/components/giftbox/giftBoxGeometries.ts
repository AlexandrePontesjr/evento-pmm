import * as THREE from "three";

/**
 * Softly beveled 3D rounded box geometry for clay/toy specular edge highlights.
 */
export function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.08,
  bevelSegments = 3
): THREE.ExtrudeGeometry {
  const r = Math.min(radius, width * 0.22, height * 0.22, depth * 0.22);
  const w = width - r * 2;
  const h = height - r * 2;
  const x = -w / 2;
  const y = -h / 2;

  const shape = new THREE.Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(depth - r * 2, 0.01),
    bevelEnabled: true,
    bevelSegments,
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

/**
 * Sculpted plush satin ribbon petal (arches out from the center knot and curls gently back).
 */
export function createSatinBowLoopGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.02);
  shape.bezierCurveTo(0.18, 0.34, 0.62, 0.42, 0.76, 0.2);
  shape.bezierCurveTo(0.86, 0.04, 0.72, -0.14, 0.42, -0.09);
  shape.bezierCurveTo(0.22, -0.06, 0.08, -0.03, 0, -0.02);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(0.16, 0.04);
  hole.bezierCurveTo(0.29, 0.19, 0.55, 0.22, 0.6, 0.12);
  hole.bezierCurveTo(0.64, 0.05, 0.54, -0.02, 0.36, -0.01);
  hole.bezierCurveTo(0.25, 0, 0.18, 0.01, 0.16, 0.04);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.038,
    bevelSize: 0.026,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.13);
  return geo;
}

/**
 * Flowing curved swallowtail ribbon tail draping outward onto the lid.
 */
export function createRibbonTailGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.04);
  shape.bezierCurveTo(0.22, 0.07, 0.46, 0.03, 0.74, -0.08);
  shape.lineTo(0.65, -0.14);
  shape.lineTo(0.75, -0.2);
  shape.bezierCurveTo(0.45, -0.12, 0.22, -0.06, 0, -0.03);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.09);
  return geo;
}

export function createStarShape(outerR = 1, innerR = 0.46, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

export function createHeartShape(size = 1): THREE.Shape {
  const s = size;
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.75 * s);
  shape.bezierCurveTo(0.85 * s, -0.2 * s, 1.05 * s, 0.65 * s, 0.48 * s, 0.85 * s);
  shape.bezierCurveTo(0.18 * s, 0.95 * s, 0, 0.65 * s, 0, 0.45 * s);
  shape.bezierCurveTo(0, 0.65 * s, -0.18 * s, 0.95 * s, -0.48 * s, 0.85 * s);
  shape.bezierCurveTo(-1.05 * s, 0.65 * s, -0.85 * s, -0.2 * s, 0, -0.75 * s);
  return shape;
}

function addBowLoops(
  bow: THREE.Group,
  loopGeo: THREE.BufferGeometry,
  mat: THREE.Material,
  angles: number[],
  opts: { posY: number; rotZ: number; scale?: [number, number, number] }
) {
  for (const angle of angles) {
    const holder = new THREE.Group();
    holder.rotation.y = angle;
    const petal = new THREE.Mesh(loopGeo, mat);
    petal.position.set(opts.scale ? 0.02 : 0.03, opts.posY, 0);
    petal.rotation.z = opts.rotZ;
    if (opts.scale) petal.scale.set(...opts.scale);
    petal.castShadow = true;
    holder.add(petal);
    bow.add(holder);
  }
}

export function buildPlushBow(
  geos: { loopGeo: THREE.BufferGeometry; tailGeo: THREE.BufferGeometry; knotGeo: THREE.BufferGeometry },
  mat: THREE.Material,
  accentMat: THREE.Material | null,
  scale: number,
  doubleTier: boolean
): THREE.Group {
  const bow = new THREE.Group();
  bow.scale.setScalar(scale);

  const knot = new THREE.Mesh(geos.knotGeo, accentMat ?? mat);
  knot.position.y = 0.08;
  knot.castShadow = true;
  bow.add(knot);

  addBowLoops(bow, geos.loopGeo, mat, [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4], {
    posY: 0.04,
    rotZ: -0.06,
  });

  if (doubleTier) {
    addBowLoops(bow, geos.loopGeo, accentMat ?? mat, [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2], {
      posY: 0.11,
      rotZ: 0.28,
      scale: [0.8, 0.85, 0.85],
    });
  }

  for (const tailAngle of [-0.45, Math.PI - 0.45]) {
    const tailHolder = new THREE.Group();
    tailHolder.rotation.y = tailAngle;
    const tail = new THREE.Mesh(geos.tailGeo, mat);
    tail.position.set(0.05, 0.01, 0);
    tail.rotation.z = -0.14;
    tail.scale.set(doubleTier ? 1.15 : 0.82, 1, doubleTier ? 1.0 : 0.82);
    tailHolder.add(tail);
    bow.add(tailHolder);
  }

  return bow;
}
