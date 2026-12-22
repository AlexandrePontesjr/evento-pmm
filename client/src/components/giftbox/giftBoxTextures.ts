import * as THREE from "three";
import type { Participant } from "../FileUpload";

export function paintGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
    grad.addColorStop(0, "rgba(255, 240, 150, 0.92)");
    grad.addColorStop(0.45, "rgba(255, 204, 51, 0.42)");
    grad.addColorStop(0.75, "rgba(255, 174, 36, 0.14)");
    grad.addColorStop(1, "rgba(255, 201, 40, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function paintInteriorGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 132);
    grad.addColorStop(0, "#fffef2");
    grad.addColorStop(0.42, "#ffe169");
    grad.addColorStop(0.78, "#ff9f1c");
    grad.addColorStop(1, "#d95d24");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function paintLightBeamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 512, 256);
    const vGrad = ctx.createLinearGradient(0, 256, 0, 0);
    vGrad.addColorStop(0, "rgba(255, 214, 64, 0.85)");
    vGrad.addColorStop(0.28, "rgba(255, 192, 36, 0.52)");
    vGrad.addColorStop(0.68, "rgba(255, 174, 36, 0.2)");
    vGrad.addColorStop(1, "rgba(255, 201, 40, 0)");
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.globalCompositeOperation = "destination-in";
    const stripeGrad = ctx.createLinearGradient(0, 0, 512, 0);
    const rays = 14;
    for (let i = 0; i <= rays; i++) {
      stripeGrad.addColorStop(i / rays, i % 2 === 0 ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.22)");
    }
    ctx.fillStyle = stripeGrad;
    ctx.fillRect(0, 0, 512, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function paintSparkleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.35, "rgba(255, 232, 128, 0.85)");
    grad.addColorStop(1, "rgba(255, 201, 40, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
    ctx.beginPath();
    ctx.moveTo(32, 6);
    ctx.quadraticCurveTo(34, 30, 58, 32);
    ctx.quadraticCurveTo(34, 34, 32, 58);
    ctx.quadraticCurveTo(30, 34, 6, 32);
    ctx.quadraticCurveTo(30, 30, 32, 6);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface TicketTexturePalette {
  borderHex?: string;
  accentHex?: string;
  stubStartHex?: string;
  stubEndHex?: string;
  paperHex?: string;
  inkHex?: string;
  badgeTextHex?: string;
}

function drawTicketStub(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stubW: number,
  winner: Participant | null,
  palette?: TicketTexturePalette
) {
  const border = palette?.borderHex ?? "#18364a";
  const accent = palette?.accentHex ?? "#ffc845";
  const stubStart = palette?.stubStartHex ?? "#4d9ea6";
  const stubEnd = palette?.stubEndHex ?? "#21616b";
  const paper = palette?.paperHex ?? "#ffffff";

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = border;
  ctx.lineWidth = 26;
  ctx.strokeRect(13, 13, width - 26, height - 26);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(26 + stubW + 10, 32, width - 26 - stubW - 46, height - 64);

  const stubGrad = ctx.createLinearGradient(0, 26, 0, height - 26);
  stubGrad.addColorStop(0, stubStart);
  stubGrad.addColorStop(1, stubEnd);
  ctx.fillStyle = stubGrad;
  ctx.fillRect(26, 26, stubW, height - 52);

  ctx.save();
  ctx.strokeStyle = border;
  ctx.lineWidth = 12;
  ctx.setLineDash([20, 16]);
  ctx.beginPath();
  ctx.moveTo(26 + stubW, 26);
  ctx.lineTo(26 + stubW, height - 26);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "900 32px Nunito, sans-serif";
  ctx.fillText("NÚMERO DA SORTE", 26 + stubW / 2, 155, stubW - 32);

  const numText = winner ? `#${winner.numero}` : "#---";
  ctx.font = "900 96px Bungee, sans-serif";
  ctx.fillText(numText, 26 + stubW / 2, 320, stubW - 40);
}

function drawTicketBadgeAndName(
  ctx: CanvasRenderingContext2D,
  width: number,
  stubW: number,
  winner: Participant | null,
  palette?: TicketTexturePalette
) {
  const border = palette?.borderHex ?? "#18364a";
  const accent = palette?.accentHex ?? "#ffc845";
  const ink = palette?.inkHex ?? "#18364a";
  const badgeText = palette?.badgeTextHex ?? ink;

  const bodyX = 26 + stubW + (width - 52 - stubW) / 2;
  const maxTextWidth = width - 52 - stubW - 90;

  const badgeW = 350;
  const badgeH = 62;
  const badgeX = bodyX - badgeW / 2;
  const badgeY = 66;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 31);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = badgeText;
  ctx.font = "900 32px Nunito, sans-serif";
  ctx.fillText("★ VENCEDOR ★", bodyX, badgeY + badgeH / 2 + 1);

  const fullName = winner ? winner.nome : "Quem será?";
  ctx.fillStyle = ink;
  const words = fullName.split(/\s+/);
  let line1 = "";
  let line2 = "";
  ctx.font = "900 92px Nunito, sans-serif";

  for (const word of words) {
    const test = line1 ? `${line1} ${word}` : word;
    if (ctx.measureText(test).width <= maxTextWidth || !line1) line1 = test;
    else line2 = line2 ? `${line2} ${word}` : word;
  }

  if (line2) {
    ctx.font = "900 76px Nunito, sans-serif";
    ctx.fillText(line1, bodyX, 275, maxTextWidth);
    ctx.fillText(line2, bodyX, 372, maxTextWidth);
  } else {
    ctx.font = "900 96px Nunito, sans-serif";
    ctx.fillText(line1, bodyX, 322, maxTextWidth);
  }
}

export function paintTicketTexture(
  winner: Participant | null,
  anisotropy = 1,
  palette?: TicketTexturePalette
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 540;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    drawTicketStub(ctx, canvas.width, canvas.height, 320, winner, palette);
    drawTicketBadgeAndName(ctx, canvas.width, 320, winner, palette);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}
