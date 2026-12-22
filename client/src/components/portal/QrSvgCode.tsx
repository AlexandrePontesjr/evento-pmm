import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrSvgCode({ value, size = 136 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", margin: 1, width: size, color: { dark: "#0F2933", light: "#FFFFFF" } })
      .then((res) => { if (alive) setSvg(res); })
      .catch(() => { if (alive) setSvg(""); });
    return () => { alive = false; };
  }, [value, size]);

  if (!svg) {
    return (
      <div
        className="flex items-center justify-center bg-[#F4F3EE] text-[10px] font-mono text-[#71858E] rounded-lg"
        style={{ width: size, height: size }}
      >
        QR
      </div>
    );
  }
  return <div style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
