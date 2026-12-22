export type OrnamentKind = "bauble" | "star" | "bell";

export interface OrnamentPalette {
  light: string;
  mid: string;
  dark: string;
  stripe: string;
  ringColor: string;
  dropShadow: string;
  bowLight?: string;
  bowDark?: string;
  mouthColor?: string;
}

export interface OrnamentVariant {
  kind: OrnamentKind;
  palette: OrnamentPalette;
}

export interface RisingOrnamentSpec extends OrnamentVariant {
  id: string;
  sideClass: string;
  sizeClass: string;
  duration: string;
  delay: string;
}

export const ORNAMENT_PALETTES = {
  crimson: {
    light: "#ffa3ac",
    mid: "#e23d4d",
    dark: "#911826",
    stripe: "#ffe484",
    ringColor: "#e23d4d",
    dropShadow: "drop-shadow(0 12px 14px rgba(145, 24, 38, 0.28))",
  },
  emerald: {
    light: "#8ce8c2",
    mid: "#1f9266",
    dark: "#0e5238",
    stripe: "#ffe484",
    ringColor: "#1f9266",
    dropShadow: "drop-shadow(0 12px 14px rgba(14, 82, 56, 0.26))",
  },
  winterBlue: {
    light: "#c4e5ff",
    mid: "#3c88cb",
    dark: "#1c4d7f",
    stripe: "#fff3c4",
    ringColor: "#3c88cb",
    dropShadow: "drop-shadow(0 12px 14px rgba(28, 77, 127, 0.26))",
  },
  gold: {
    light: "#fff9cc",
    mid: "#ffc83d",
    dark: "#c9760a",
    stripe: "#fff6cc",
    ringColor: "#f0a51a",
    dropShadow: "drop-shadow(0 12px 14px rgba(186, 110, 10, 0.28))",
  },
  champagne: {
    light: "#fff2d9",
    mid: "#f5aa5c",
    dark: "#bf6622",
    stripe: "#fff7e6",
    ringColor: "#eb933f",
    dropShadow: "drop-shadow(0 12px 14px rgba(176, 92, 30, 0.26))",
  },
  bellGold: {
    light: "#fff6c7",
    mid: "#f3b12f",
    dark: "#a85f0b",
    stripe: "#fff7cf",
    ringColor: "#e63946",
    dropShadow: "drop-shadow(0 12px 14px rgba(168, 95, 11, 0.28))",
    bowLight: "#ff7582",
    bowDark: "#c41e30",
    mouthColor: "#633306",
  },
  bellSilver: {
    light: "#ffffff",
    mid: "#c2d6ea",
    dark: "#6583a3",
    stripe: "#ffffff",
    ringColor: "#e63946",
    dropShadow: "drop-shadow(0 12px 14px rgba(72, 102, 134, 0.28))",
    bowLight: "#ff7582",
    bowDark: "#c41e30",
    mouthColor: "#3c546e",
  },
} satisfies Record<string, OrnamentPalette>;

export const SPAWN_ORNAMENT_VARIANTS: OrnamentVariant[] = [
  { kind: "bauble", palette: ORNAMENT_PALETTES.crimson },
  { kind: "star", palette: ORNAMENT_PALETTES.gold },
  { kind: "bell", palette: ORNAMENT_PALETTES.bellGold },
  { kind: "bauble", palette: ORNAMENT_PALETTES.winterBlue },
  { kind: "bauble", palette: ORNAMENT_PALETTES.emerald },
  { kind: "star", palette: ORNAMENT_PALETTES.champagne },
  { kind: "bell", palette: ORNAMENT_PALETTES.bellSilver },
];

export const SPAWN_SIDE_CLASSES = [
  "hidden lg:block left-[3.5%]",
  "hidden lg:block left-[7.5%]",
  "hidden lg:block right-[3.5%]",
  "hidden lg:block right-[7.8%]",
  "hidden xl:block left-[10.5%]",
  "hidden xl:block right-[10.5%]",
];

export const RISING_ORNAMENTS: RisingOrnamentSpec[] = [
  { id: "rise-left-1", sideClass: "hidden lg:block left-[2.2%]", sizeClass: "w-12 h-[58px]", kind: "bauble", palette: ORNAMENT_PALETTES.emerald, duration: "17s", delay: "-3s" },
  { id: "rise-left-2", sideClass: "hidden xl:block left-[6.8%]", sizeClass: "w-10 h-12", kind: "star", palette: ORNAMENT_PALETTES.gold, duration: "14s", delay: "-9s" },
  { id: "rise-left-3", sideClass: "hidden 2xl:block left-[10.5%]", sizeClass: "w-[52px] h-16", kind: "bell", palette: ORNAMENT_PALETTES.bellGold, duration: "19s", delay: "-14s" },
  { id: "rise-right-1", sideClass: "hidden lg:block right-[2.4%]", sizeClass: "w-[52px] h-16", kind: "bauble", palette: ORNAMENT_PALETTES.crimson, duration: "16s", delay: "-5s" },
  { id: "rise-right-2", sideClass: "hidden xl:block right-[7.2%]", sizeClass: "w-10 h-12", kind: "star", palette: ORNAMENT_PALETTES.champagne, duration: "15s", delay: "-11s" },
  { id: "rise-right-3", sideClass: "hidden 2xl:block right-[10.8%]", sizeClass: "w-11 h-[54px]", kind: "bell", palette: ORNAMENT_PALETTES.bellSilver, duration: "18s", delay: "-1s" },
];

export const POP_GLINTS = [
  { px: "-36px", py: "-30px", prot: "-35deg", color: "#fff7c2", size: 18 },
  { px: "38px", py: "-28px", prot: "40deg", color: "#ffc845", size: 17 },
  { px: "-42px", py: "8px", prot: "25deg", color: "#ffffff", size: 15 },
  { px: "42px", py: "10px", prot: "-45deg", color: "#9fd8dc", size: 16 },
  { px: "-18px", py: "38px", prot: "55deg", color: "#ffd1d8", size: 15 },
  { px: "22px", py: "34px", prot: "-25deg", color: "#fff7c2", size: 17 },
  { px: "0px", py: "-44px", prot: "15deg", color: "#ffffff", size: 19 },
  { px: "-26px", py: "-10px", prot: "-60deg", color: "#ffe078", size: 13 },
  { px: "26px", py: "-8px", prot: "65deg", color: "#ffffff", size: 13 },
  { px: "0px", py: "40px", prot: "-15deg", color: "#ffc845", size: 14 },
];

export const POP_PARTICLES = [
  { px: "-24px", py: "-38px", color: "#ffc845" },
  { px: "26px", py: "-36px", color: "#43b6be" },
  { px: "-34px", py: "26px", color: "#f48b97" },
  { px: "34px", py: "24px", color: "#5da3db" },
  { px: "-40px", py: "-8px", color: "#fff7c2" },
  { px: "40px", py: "-6px", color: "#ffffff" },
];

export const BOX_RIBBONS = [
  { rx: "-34px", ry: "-86px", rrot: "-42deg", delay: "20ms", color: "#ffc845" },
  { rx: "-14px", ry: "-102px", rrot: "28deg", delay: "55ms", color: "#f48b97" },
  { rx: "6px", ry: "-108px", rrot: "-30deg", delay: "35ms", color: "#43b6be" },
  { rx: "28px", ry: "-90px", rrot: "48deg", delay: "70ms", color: "#5da3db" },
  { rx: "40px", ry: "-74px", rrot: "-22deg", delay: "95ms", color: "#fff6ea" },
];

export const BOX_MINI_ORNAMENTS: Array<{
  bx: string;
  by: string;
  brot: string;
  delay: string;
  kind: OrnamentKind;
  palette: OrnamentPalette;
}> = [
  { bx: "-22px", by: "-108px", brot: "-10deg", delay: "0ms", kind: "bauble", palette: ORNAMENT_PALETTES.crimson },
  { bx: "-6px", by: "-124px", brot: "6deg", delay: "60ms", kind: "star", palette: ORNAMENT_PALETTES.gold },
  { bx: "10px", by: "-114px", brot: "-7deg", delay: "110ms", kind: "bell", palette: ORNAMENT_PALETTES.bellGold },
  { bx: "24px", by: "-98px", brot: "12deg", delay: "160ms", kind: "bauble", palette: ORNAMENT_PALETTES.winterBlue },
];

export const BOX_CONFETTI = [
  { cx: "-36px", cy: "-54px", crot: "-130deg", delay: "0ms", color: "#ffc845", round: false },
  { cx: "-24px", cy: "-72px", crot: "95deg", delay: "30ms", color: "#f48b97", round: true },
  { cx: "-12px", cy: "-60px", crot: "-165deg", delay: "50ms", color: "#43b6be", round: false },
  { cx: "0px", cy: "-78px", crot: "145deg", delay: "20ms", color: "#fff6ea", round: false },
  { cx: "14px", cy: "-62px", crot: "-115deg", delay: "40ms", color: "#5da3db", round: true },
  { cx: "26px", cy: "-70px", crot: "175deg", delay: "70ms", color: "#ffc845", round: false },
  { cx: "36px", cy: "-50px", crot: "-90deg", delay: "85ms", color: "#e45a67", round: false },
  { cx: "-18px", cy: "-42px", crot: "120deg", delay: "60ms", color: "#2aa889", round: true },
  { cx: "20px", cy: "-40px", crot: "-140deg", delay: "75ms", color: "#ffe078", round: false },
];
