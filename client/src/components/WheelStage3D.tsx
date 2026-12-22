import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { GiftBoxState } from "./GiftBoxStage";

interface WheelStage3DProps {
  state: GiftBoxState;
  colorsHex?: string[];
  accentHex?: string;
}

/**
 * Lightweight Three.js 3D Prize Wheel / Drum stage using campaign palette colors.
 * Accelerates smoothly while spinning, decelerates on opening, and glows on winner.
 */
export default function WheelStage3D({
  state,
  colorsHex = ["#164e87", "#d99b26", "#28927c", "#5ea3e0", "#f4c95d", "#e45a67"],
  accentHex = "#f4c95d",
}: WheelStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<GiftBoxState>(state);
  stateRef.current = state;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 300;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 7.6);
    camera.lookAt(0, 0, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4, 6, 7);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(accentHex, 1.4, 18);
    rimLight.position.set(-4, 3, 4);
    scene.add(rimLight);

    const wheelGroup = new THREE.Group();
    scene.add(wheelGroup);

    const sliceCount = 12;
    const radius = 2.25;
    const depth = 0.36;
    const sliceAngle = (Math.PI * 2) / sliceCount;

    const safeColors = colorsHex.length >= 2 ? colorsHex : ["#164e87", "#d99b26", "#28927c"];

    for (let i = 0; i < sliceCount; i++) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.absarc(0, 0, radius, i * sliceAngle, (i + 1) * sliceAngle, false);
      shape.lineTo(0, 0);

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.02,
        bevelSegments: 2,
      });
      geo.translate(0, 0, -depth / 2);

      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(safeColors[i % safeColors.length]),
        roughness: 0.32,
        metalness: 0.14,
      });
      wheelGroup.add(new THREE.Mesh(geo, mat));

      // Rim peg
      const pegAngle = i * sliceAngle;
      const pegGeo = new THREE.SphereGeometry(0.085, 12, 12);
      const pegMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(accentHex),
        roughness: 0.2,
        metalness: 0.6,
      });
      const peg = new THREE.Mesh(pegGeo, pegMat);
      peg.position.set(
        Math.cos(pegAngle) * (radius - 0.12),
        Math.sin(pegAngle) * (radius - 0.12),
        depth / 2 + 0.05
      );
      wheelGroup.add(peg);
    }

    // Center hub + outer metallic ring
    const ringGeo = new THREE.TorusGeometry(radius + 0.06, 0.09, 16, 64);
    const ringMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentHex),
      roughness: 0.22,
      metalness: 0.55,
    });
    wheelGroup.add(new THREE.Mesh(ringGeo, ringMat));

    const hubGeo = new THREE.CylinderGeometry(0.45, 0.45, depth + 0.16, 32);
    hubGeo.rotateX(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, ringMat);
    wheelGroup.add(hub);

    // Top pointer triangle
    const pointerGeo = new THREE.ConeGeometry(0.24, 0.52, 4);
    pointerGeo.rotateZ(Math.PI);
    const pointerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 0.4,
      roughness: 0.25,
    });
    const pointer = new THREE.Mesh(pointerGeo, pointerMat);
    pointer.position.set(0, radius + 0.32, depth / 2 + 0.08);
    scene.add(pointer);

    let angularVelocity = 0.008;
    let rafId = 0;
    let t = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      t += 0.016;

      const currentState = stateRef.current;
      const targetVelocity =
        currentState === "spinning"
          ? 0.26
          : currentState === "opening"
            ? 0.045
            : currentState === "winner"
              ? 0.012
              : 0.008;

      angularVelocity += (targetVelocity - angularVelocity) * 0.06;
      wheelGroup.rotation.z -= angularVelocity;
      wheelGroup.rotation.y = Math.sin(t * 0.8) * (currentState === "spinning" ? 0.16 : 0.1);
      pointer.rotation.z =
        currentState === "spinning" ? Math.sin(t * 28) * 0.18 : Math.sin(t * 2) * 0.03;

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 300;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    handleResize();
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
    };
  }, [colorsHex.join(","), accentHex]);

  return (
    <div
      ref={mountRef}
      className="w-full h-[clamp(210px,33dvh,280px)] sm:h-[310px] lg:h-[340px] qhd:h-[420px] relative"
      aria-label="Roleta 3D do sorteio"
    />
  );
}
