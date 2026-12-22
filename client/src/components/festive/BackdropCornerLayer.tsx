import { FloorGiftBox, type FloorGiftBoxProps } from "./FloorGiftBox";

const CLAY_ORBS = [
  {
    className: "hidden xl:block absolute bottom-24 left-[3.2%] w-11 h-11 rounded-full animate-clay-float",
    style: {
      animationDelay: "-3.1s",
      background: "radial-gradient(circle at 32% 30%, #ffdbe0 0%, #f48b97 55%, #c95264 100%)",
      boxShadow: "0 14px 22px -6px rgba(201, 82, 100, 0.28)",
    },
  },
  {
    className: "hidden lg:block absolute bottom-44 left-[6.5%] w-6 h-6 rounded-full animate-clay-float-slow",
    style: {
      animationDelay: "-1.2s",
      background: "radial-gradient(circle at 35% 30%, #b5f0ef 0%, #3ca6aa 65%, #1d6d74 100%)",
      boxShadow: "0 8px 14px -4px rgba(29, 109, 116, 0.28)",
    },
  },
  {
    className: "hidden lg:block absolute bottom-28 right-[4.5%] w-9 h-9 rounded-full animate-clay-float-slow",
    style: {
      animationDelay: "-2.2s",
      background: "radial-gradient(circle at 34% 30%, #fff4bf 0%, #ffc845 60%, #d48918 100%)",
      boxShadow: "0 12px 18px -6px rgba(212, 137, 24, 0.3)",
    },
  },
  {
    className: "hidden xl:block absolute bottom-48 right-[8%] w-5 h-5 rounded-full animate-clay-float",
    style: {
      animationDelay: "-4.1s",
      background: "radial-gradient(circle at 35% 30%, #c8e5fb 0%, #4f92c9 65%, #2b608e 100%)",
      boxShadow: "0 8px 12px -4px rgba(43, 96, 142, 0.28)",
    },
  },
];

const FLOOR_BOXES: FloorGiftBoxProps[] = [
  { className: "hidden lg:block left-[1.6%]", width: 64, height: 58, boxGradient: "linear-gradient(180deg, #2ca0a8 0%, #1b6f78 100%)", lidGradient: "linear-gradient(180deg, #43b6be 0%, #23838c 100%)", ribbonColor: "#ffc845", shadowColor: "#10454d", rotate: "-3deg", openDirection: "left" },
  { className: "hidden xl:block left-[5.8%]", width: 48, height: 44, boxGradient: "linear-gradient(180deg, #f6838d 0%, #e45a67 100%)", lidGradient: "linear-gradient(180deg, #ff9aa3 0%, #ec6c78 100%)", ribbonColor: "#fff6ea", shadowColor: "#b83d4c", rotate: "4deg", openDirection: "left" },
  { className: "hidden 2xl:block left-[9.2%]", width: 40, height: 36, boxGradient: "linear-gradient(180deg, #ffe078 0%, #f7bc32 100%)", lidGradient: "linear-gradient(180deg, #ffea9f 0%, #f9ca52 100%)", ribbonColor: "#1e7880", shadowColor: "#c98b14", rotate: "-2deg", openDirection: "left" },
  { className: "hidden lg:block right-[1.8%]", width: 62, height: 56, boxGradient: "linear-gradient(180deg, #f6838d 0%, #e45a67 100%)", lidGradient: "linear-gradient(180deg, #ff9aa3 0%, #ec6c78 100%)", ribbonColor: "#ffe078", shadowColor: "#b83d4c", rotate: "3deg", openDirection: "right" },
  { className: "hidden xl:block right-[6%]", width: 50, height: 44, boxGradient: "linear-gradient(180deg, #ffe078 0%, #f7bc32 100%)", lidGradient: "linear-gradient(180deg, #ffea9f 0%, #f9ca52 100%)", ribbonColor: "#e45a67", shadowColor: "#c98b14", rotate: "-4deg", openDirection: "right" },
  { className: "hidden 2xl:block right-[9.5%]", width: 42, height: 38, boxGradient: "linear-gradient(180deg, #5da3db 0%, #2e73ab 100%)", lidGradient: "linear-gradient(180deg, #7db9e8 0%, #3b84be 100%)", ribbonColor: "#fff6ea", shadowColor: "#1d4d75", rotate: "2deg", openDirection: "right" },
];

export function BackdropCornerLayer() {
  return (
    <>
      {CLAY_ORBS.map((orb, idx) => (
        <div key={`orb-${idx}`} className={orb.className} style={orb.style} />
      ))}
      {FLOOR_BOXES.map((box, idx) => (
        <FloorGiftBox key={`fbox-${idx}`} {...box} />
      ))}
    </>
  );
}
