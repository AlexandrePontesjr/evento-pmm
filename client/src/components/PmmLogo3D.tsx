import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { withBase } from "@/lib/basePath";

interface PmmLogo3DProps {
  className?: string;
}

export default function PmmLogo3D({ className = "" }: PmmLogo3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isHoveredRef = useRef(false);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setFallback(true);
      return;
    }

    const width = container.clientWidth || 132;
    const height = container.clientHeight || 50;

    renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, 2), 3));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(22, width / height, 0.1, 1000);
    camera.position.set(0, 0, 152);

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.8);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfffcf5, 2.0);
    keyLight.position.set(40, 60, 120);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9fd8dc, 1.1);
    rimLight.position.set(-50, -30, 80);
    scene.add(rimLight);

    const backLight = new THREE.DirectionalLight(0xfffcf5, 1.6);
    backLight.position.set(-30, 40, -120);
    scene.add(backLight);

    const pivot = new THREE.Group();
    scene.add(pivot);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    let isDisposed = false;

    const loader = new SVGLoader();
    loader.load(
      withBase("/pmm.svg"),
      (data) => {
        if (isDisposed) return;

        const svgGroup = new THREE.Group();
        svgGroup.scale.y = -1;

        for (const path of data.paths) {
          const style = path.userData?.style as { fill?: string } | undefined;
          const fillColor = style?.fill;
          if (!fillColor || fillColor === "none") continue;

          const isSubtitle = String(fillColor).toLowerCase() === "#6d7785";
          const material = new THREE.MeshStandardMaterial({
            color: isSubtitle ? 0x4d9ea6 : 0x21616b,
            roughness: isSubtitle ? 0.35 : 0.25,
            metalness: isSubtitle ? 0.18 : 0.28,
          });
          materials.push(material);

          const shapes = SVGLoader.createShapes(path);
          for (const shape of shapes) {
            const geometry = new THREE.ExtrudeGeometry(shape, {
              depth: isSubtitle ? 2.0 : 4.0,
              bevelEnabled: !isSubtitle,
              bevelThickness: 0.35,
              bevelSize: 0.15,
              bevelSegments: 3,
              curveSegments: 24,
            });
            geometries.push(geometry);

            const mesh = new THREE.Mesh(geometry, material);
            svgGroup.add(mesh);
          }
        }

        const box = new THREE.Box3().setFromObject(svgGroup);
        const center = box.getCenter(new THREE.Vector3());
        svgGroup.position.sub(center);

        const size = box.getSize(new THREE.Vector3());
        const targetWidth = 104;
        const scale = size.x > 0 ? targetWidth / size.x : 1;
        svgGroup.scale.multiplyScalar(scale);

        pivot.add(svgGroup);
      },
      undefined,
      () => {
        if (!isDisposed) setFallback(true);
      }
    );

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      if (isDisposed) return;
      rafId = window.requestAnimationFrame(animate);

      const delta = clock.getDelta();
      const elapsed = clock.elapsedTime;
      if (!prefersReducedMotion) {
        const spinSpeed = isHoveredRef.current ? 1.8 : 0.75;
        pivot.rotation.y = (pivot.rotation.y + delta * spinSpeed) % (Math.PI * 2);

        const targetRotX = isHoveredRef.current
          ? Math.cos(elapsed * 2.0) * 0.1
          : Math.cos(elapsed * 1.1) * 0.05;
        pivot.rotation.x += (targetRotX - pivot.rotation.x) * 0.08;
      }

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container || isDisposed) return;
      const nextWidth = container.clientWidth || 126;
      const nextHeight = container.clientHeight || 48;
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, []);

  if (fallback) {
    return (
      <img
        src={withBase("/pmm.svg")}
        alt="PMM"
        className={`h-8 sm:h-10 qhd:h-12 uhd:h-16 w-auto block ${className}`}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label="Logo PMM 3D"
      onMouseEnter={() => {
        isHoveredRef.current = true;
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
      }}
      className={`w-[104px] h-[42px] sm:w-[126px] sm:h-[48px] qhd:w-[154px] qhd:h-[58px] uhd:w-[200px] uhd:h-[76px] select-none ${className}`}
    />
  );
}
