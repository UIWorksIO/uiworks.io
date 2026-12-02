import { useEffect, useRef } from "react";

type HexCell = {
  x: number;
  y: number;
  heat: number;
  base: number;
};

/**
 * Hero ambient: full-screen hex lattice + mouse trail + V arcs.
 */
export function AmbientCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let cells: HexCell[] = [];
    let hexSize = 16;
    const mouse = { x: -9999, y: -9999, px: -9999, py: -9999, active: false };
    const trail: { x: number; y: number; life: number }[] = [];

    const hexCorner = (cx: number, cy: number, size: number, i: number) => {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      return [cx + Math.cos(a) * size, cy + Math.sin(a) * size] as const;
    };

    const drawHex = (
      cx: number,
      cy: number,
      size: number,
      fill: string | null,
      stroke: string | null,
      lineWidth = 1,
    ) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const [x, y] = hexCorner(cx, cy, size, i);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
    };

    const buildGrid = () => {
      cells = [];
      const wHex = hexSize * Math.sqrt(3);
      const hHex = hexSize * 1.5;
      const cols = Math.ceil(w / wHex) + 3;
      const rows = Math.ceil(h / hHex) + 3;

      for (let row = -1; row < rows; row++) {
        for (let col = -1; col < cols; col++) {
          const x = col * wHex + (row % 2 ? wHex / 2 : 0);
          const y = row * hHex;
          const nx = x / w - 0.5;
          const ny = y / h - 0.45;
          const dist = Math.hypot(nx * 1.15, ny * 1.05);
          const base = Math.max(0, 0.22 - dist * 0.18) + Math.random() * 0.04;
          cells.push({ x, y, heat: 0, base });
        }
      }
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      hexSize = w < 640 ? 14 : w < 1100 ? 16 : 18;
      buildGrid();
    };

    const paintAlongSegment = (x0: number, y0: number, x1: number, y1: number) => {
      const dist = Math.hypot(x1 - x0, y1 - y0);
      const steps = Math.max(1, Math.ceil(dist / 8));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        trail.push({ x, y, life: 1 });
        const radius = hexSize * 3.2;
        for (const cell of cells) {
          const d = Math.hypot(cell.x - x, cell.y - y);
          if (d < radius) {
            const strength = (1 - d / radius) ** 1.6;
            cell.heat = Math.min(1.35, cell.heat + strength * 0.55);
          }
        }
      }
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (mouse.active) paintAlongSegment(mouse.px, mouse.py, x, y);
      else paintAlongSegment(x, y, x, y);
      mouse.px = x;
      mouse.py = y;
      mouse.x = x;
      mouse.y = y;
      mouse.active = true;
    };

    const onLeave = () => {
      mouse.active = false;
      mouse.x = -9999;
      mouse.y = -9999;
    };

    const tick = (t: number) => {
      ctx.clearRect(0, 0, w, h);

      const blooms = [
        { x: 0.28, y: 0.36, r: Math.min(w, h) * 0.42, a: 0.16 },
        { x: 0.72, y: 0.4, r: Math.min(w, h) * 0.36, a: 0.13 },
        { x: 0.5, y: 0.58, r: Math.min(w, h) * 0.3, a: 0.1 },
      ];
      for (const b of blooms) {
        const ox = (b.x + Math.sin(t * 0.00022 + b.x * 8) * 0.03) * w;
        const oy = (b.y + Math.cos(t * 0.00028 + b.y * 6) * 0.025) * h;
        const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, b.r);
        g.addColorStop(0, `rgba(241,90,36,${b.a})`);
        g.addColorStop(0.55, "rgba(241,90,36,0.04)");
        g.addColorStop(1, "rgba(241,90,36,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, oy, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // V framing arcs (legacy)
      ctx.strokeStyle = "rgba(241,90,36,0.32)";
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(w * 0.1, h * 0.1);
      ctx.quadraticCurveTo(w * 0.26, h * 0.5, w * 0.4, h * 0.92);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 0.9, h * 0.1);
      ctx.quadraticCurveTo(w * 0.74, h * 0.5, w * 0.6, h * 0.92);
      ctx.stroke();

      for (const cell of cells) {
        cell.heat *= 0.935;
        if (cell.heat < 0.01) cell.heat = 0;

        const intensity = Math.min(1, cell.base * 0.9 + cell.heat);
        if (intensity < 0.02) continue;

        if (cell.heat > 0.08) {
          const fillA = Math.min(0.55, 0.08 + cell.heat * 0.42);
          const strokeA = Math.min(0.7, 0.15 + cell.heat * 0.5);
          drawHex(
            cell.x,
            cell.y,
            hexSize * (0.72 + cell.heat * 0.12),
            `rgba(241,90,36,${fillA})`,
            `rgba(241,90,36,${strokeA})`,
            1.1,
          );
          if (cell.heat > 0.25) {
            ctx.fillStyle = `rgba(241,90,36,${0.35 * cell.heat})`;
            for (let i = 0; i < 5; i++) {
              const a = (i / 5) * Math.PI * 2 + t * 0.001;
              const rr = hexSize * 0.28;
              ctx.beginPath();
              ctx.arc(cell.x + Math.cos(a) * rr, cell.y + Math.sin(a) * rr, 1.1, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else {
          drawHex(
            cell.x,
            cell.y,
            hexSize * 0.72,
            null,
            `rgba(241,90,36,${0.08 + intensity * 0.2})`,
            0.8,
          );
          ctx.fillStyle = `rgba(241,90,36,${0.12 + intensity * 0.25})`;
          ctx.beginPath();
          ctx.arc(cell.x, cell.y, 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (let i = trail.length - 1; i >= 0; i--) {
        const p = trail[i];
        p.life *= 0.92;
        if (p.life < 0.03) {
          trail.splice(i, 1);
          continue;
        }
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, hexSize * 3.5);
        g.addColorStop(0, `rgba(241,90,36,${0.12 * p.life})`);
        g.addColorStop(1, "rgba(241,90,36,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, hexSize * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      const veil = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.08, w * 0.5, h * 0.42, w * 0.42);
      veil.addColorStop(0, "rgba(250,247,242,0.72)");
      veil.addColorStop(0.55, "rgba(250,247,242,0.28)");
      veil.addColorStop(1, "rgba(250,247,242,0)");
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, w, h);

      raf = requestAnimationFrame(tick);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("pointerleave", onLeave);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden />;
}
