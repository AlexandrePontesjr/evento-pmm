import { useCallback, useRef, useState, type CSSProperties } from "react";
import {
  ORNAMENT_PALETTES,
  RISING_ORNAMENTS,
  SPAWN_ORNAMENT_VARIANTS,
  SPAWN_SIDE_CLASSES,
  type RisingOrnamentSpec,
} from "./festive/ornamentData";
import { ChristmasOrnamentSvg, type ChristmasOrnamentSvgProps } from "./festive/ChristmasOrnamentSvg";
import { InteractiveOrnament } from "./festive/InteractiveOrnament";
import { BackdropCornerLayer } from "./festive/BackdropCornerLayer";

export { ORNAMENT_PALETTES, ChristmasOrnamentSvg, type ChristmasOrnamentSvgProps };

function createSpawnedOrnament(idx: number): RisingOrnamentSpec {
  const variant = SPAWN_ORNAMENT_VARIANTS[idx % SPAWN_ORNAMENT_VARIANTS.length];
  const sizes = ["w-10 h-12", "w-12 h-[58px]", "w-[52px] h-16"];
  return {
    id: `spawn-${idx}`,
    sideClass: SPAWN_SIDE_CLASSES[idx % SPAWN_SIDE_CLASSES.length],
    sizeClass: sizes[idx % sizes.length],
    kind: variant.kind,
    palette: variant.palette,
    duration: `${13 + (idx % 4)}s`,
    delay: "0s",
  };
}

export default function FestiveBackdrop() {
  const [spawnedOrnaments, setSpawnedOrnaments] = useState<RisingOrnamentSpec[]>([]);
  const spawnCounterRef = useRef(0);

  const handleOrnamentPop = useCallback(() => {
    const newOrnament = createSpawnedOrnament(spawnCounterRef.current++);
    setSpawnedOrnaments((prev) => [...prev.slice(-9), newOrnament]);
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none select-none fixed inset-0 overflow-hidden z-0">
      {[...RISING_ORNAMENTS, ...spawnedOrnaments].map((orn) => (
        <InteractiveOrnament
          key={orn.id}
          wrapperClassName={`absolute bottom-0 animate-balloon-rise ${orn.sideClass}`}
          wrapperStyle={{ "--rise-duration": orn.duration, animationDelay: orn.delay } as CSSProperties}
          sizeClass={orn.sizeClass}
          kind={orn.kind}
          palette={orn.palette}
          onPop={handleOrnamentPop}
        />
      ))}
      <InteractiveOrnament wrapperClassName="hidden lg:block absolute top-28 left-[3%] animate-clay-float-slow" sizeClass="w-[68px] h-[82px]" kind="bauble" palette={ORNAMENT_PALETTES.crimson} onPop={handleOrnamentPop} />
      <InteractiveOrnament wrapperClassName="hidden xl:block absolute top-56 left-[7.5%] animate-clay-float" wrapperStyle={{ animationDelay: "-1.8s" }} sizeClass="w-12 h-[58px]" kind="star" palette={ORNAMENT_PALETTES.gold} onPop={handleOrnamentPop} />
      <InteractiveOrnament wrapperClassName="hidden lg:block absolute top-24 right-[3.5%] animate-clay-float" wrapperStyle={{ animationDelay: "-0.9s" }} sizeClass="w-16 h-[78px]" kind="bell" palette={ORNAMENT_PALETTES.bellGold} onPop={handleOrnamentPop} />
      <BackdropCornerLayer />
    </div>
  );
}
