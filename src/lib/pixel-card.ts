/**
 * Shareable "Pixel Card" — a 1080×1920 (Instagram/WhatsApp Story) PNG drawn on a canvas:
 * brand, headline, the real India outline with the person's glowing dot, pixel number,
 * name + city, their note, and the link to find it.
 */
import { loadIndiaBoundary } from "@/lib/india-boundary";
import { formatIN } from "@/lib/demo-feed";

export const SITE_HOST = "ekdiya.in";

export type CardData = {
  number: number;
  name: string;
  city: string;
  state: string;
  note?: string;
  lon: number;
  lat: number;
  totalLit: number;
};

const W = 1080;
const H = 1920;
const DISPLAY = '"Space Grotesk", ui-sans-serif, system-ui, sans-serif';
const BODY = '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';

// India bounds for the mini map (lon/lat) and a Web-Mercator y so it matches the live map.
const B = { minLon: 67.8, maxLon: 97.8, minLat: 6.2, maxLat: 37.4 };
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1]!.replace(/\s+\S*$/, "")}…`;
  }
  return lines;
}

export async function renderPixelCard(d: CardData): Promise<Blob> {
  try {
    await document.fonts.ready;
    await Promise.all([
      document.fonts.load(`700 120px ${DISPLAY}`),
      document.fonts.load(`600 40px ${BODY}`),
    ]);
  } catch {
    /* fall back to system fonts */
  }

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  // background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1c1a44");
  bg.addColorStop(0.45, "#0c1126");
  bg.addColorStop(1, "#060816");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // mini map frame
  const mapBox = { x: 110, y: 470, w: 860, h: 860 };
  const x0 = mercY(B.minLat);
  const x1 = mercY(B.maxLat);
  const scale = Math.min(mapBox.w / (B.maxLon - B.minLon), mapBox.h / (((x1 - x0) * 180) / Math.PI));
  const mapW = (B.maxLon - B.minLon) * scale;
  const mapH = (((x1 - x0) * 180) / Math.PI) * scale;
  const ox = mapBox.x + (mapBox.w - mapW) / 2;
  const oy = mapBox.y + (mapBox.h - mapH) / 2;
  const px = (lon: number) => ox + (lon - B.minLon) * scale;
  const py = (lat: number) => oy + ((x1 - mercY(lat)) * 180 * scale) / Math.PI;

  const dx = px(d.lon);
  const dy = py(d.lat);

  // warm glow behind the person's dot
  const glow = ctx.createRadialGradient(dx, dy, 0, dx, dy, 420);
  glow.addColorStop(0, "rgba(255,120,190,0.35)");
  glow.addColorStop(0.35, "rgba(255,140,60,0.14)");
  glow.addColorStop(1, "rgba(255,140,60,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // India outline (official boundary)
  try {
    const b = await loadIndiaBoundary();
    const drawLines = () => {
      ctx.beginPath();
      for (const line of b.outline.geometry.coordinates) {
        line.forEach(([lon, lat], i) =>
          i ? ctx.lineTo(px(lon!), py(lat!)) : ctx.moveTo(px(lon!), py(lat!)),
        );
      }
    };
    // soft fill of the land
    ctx.save();
    ctx.beginPath();
    for (const f of b.states.features) {
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const poly of polys)
        for (const ring of poly)
          ring.forEach(([lon, lat], i) =>
            i ? ctx.lineTo(px(lon!), py(lat!)) : ctx.moveTo(px(lon!), py(lat!)),
          );
    }
    ctx.fillStyle = "rgba(255,170,90,0.06)";
    ctx.fill("evenodd");
    ctx.restore();

    ctx.save();
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(255,138,48,0.9)";
    ctx.shadowBlur = 24;
    ctx.strokeStyle = "rgba(255,150,70,0.55)";
    ctx.lineWidth = 5;
    drawLines();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255,205,160,0.9)";
    ctx.lineWidth = 2;
    drawLines();
    ctx.stroke();
    ctx.restore();
  } catch {
    /* card still works without the outline */
  }

  // the dot: rings + glow + core
  for (const [r, a] of [
    [70, 0.18],
    [46, 0.35],
  ] as const) {
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,120,190,${a})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.save();
  ctx.shadowColor = "rgba(255,120,190,1)";
  ctx.shadowBlur = 40;
  ctx.beginPath();
  ctx.arc(dx, dy, 16, 0, Math.PI * 2);
  ctx.fillStyle = "#ff78be";
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(dx, dy, 16, 0, Math.PI * 2);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.stroke();

  const hot = ctx.createLinearGradient(0, 0, W, 0);
  hot.addColorStop(0, "#ff8a3d");
  hot.addColorStop(0.55, "#ff5f7a");
  hot.addColorStop(1, "#ff5fb0");

  // brand
  ctx.textBaseline = "alphabetic";
  ctx.beginPath();
  ctx.arc(140, 140, 46, 0, Math.PI * 2);
  ctx.fillStyle = hot;
  ctx.fill();
  ctx.fillStyle = "#2a1406";
  ctx.font = `700 40px ${DISPLAY}`;
  ctx.textAlign = "center";
  // a glowing dot, matching the badge on the site (no "₹1" — nothing is sold)
  ctx.beginPath();
  ctx.arc(140, 140, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = "left";
  ctx.fillStyle = "#f4f5fb";
  ctx.font = `700 44px ${DISPLAY}`;
  ctx.fillText(SITE_HOST, 206, 156);

  // headline
  ctx.font = `700 132px ${DISPLAY}`;
  ctx.fillStyle = "#f4f5fb";
  ctx.fillText("I LIT UP", 96, 330);
  ctx.fillStyle = hot;
  ctx.fillText("INDIA.", 96, 452);

  // pixel number + person
  ctx.textAlign = "center";
  ctx.font = `600 30px ${BODY}`;
  ctx.fillStyle = "rgba(220,224,240,0.75)";
  ctx.fillText("M Y   D O T   O N   I N D I A", W / 2, 1400);
  ctx.font = `700 96px ${DISPLAY}`;
  ctx.fillStyle = hot;
  ctx.fillText(`#${formatIN(d.number)}`, W / 2, 1500);

  ctx.font = `700 46px ${BODY}`;
  ctx.fillStyle = "#f4f5fb";
  ctx.fillText(`${d.name} · ${d.city}`, W / 2, 1582);
  ctx.font = `500 34px ${BODY}`;
  ctx.fillStyle = "rgba(220,224,240,0.75)";
  ctx.fillText(d.state, W / 2, 1630);

  let y = 1700;
  if (d.note) {
    ctx.font = `italic 500 38px ${BODY}`;
    ctx.fillStyle = "#ffffff";
    for (const l of wrap(ctx, `“${d.note}”`, 860, 2)) {
      ctx.fillText(l, W / 2, y);
      y += 50;
    }
  }

  // footer
  ctx.font = `600 34px ${BODY}`;
  ctx.fillStyle = "rgba(220,224,240,0.8)";
  ctx.fillText(`${formatIN(d.totalLit)} dots and counting`, W / 2, 1820);
  ctx.font = `700 40px ${DISPLAY}`;
  ctx.fillStyle = hot;
  ctx.fillText(`Find your place → ${SITE_HOST}`, W / 2, 1878);

  return await new Promise<Blob>((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("Could not create image"))), "image/png"),
  );
}
