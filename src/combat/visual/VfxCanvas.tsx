import React, { useEffect, useRef } from 'react';
import type { StageAtmosphere, VfxKind } from '../core/types';

export interface ActiveVfxCue {
  id: string;
  kind: VfxKind;
  fromX: number; // 0..1 normalized
  fromY: number; // 0..1 normalized
  toX: number;   // 0..1 normalized
  toY: number;   // 0..1 normalized
  colorHex: string;
  startedAt: number;
  durationMs: number;
  beamSpriteUrl?: string;
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  color: string;
}

interface VfxCanvasProps {
  atmosphere: StageAtmosphere;
  cues: ActiveVfxCue[];
}

function makeAmbientParticles(atmosphere: StageAtmosphere): AmbientParticle[] {
  const count = atmosphere === 'hellfire' ? 38 : atmosphere === 'city_night' ? 24 : 20;
  return Array.from({ length: count }, (_, i) => {
    const isHell = atmosphere === 'hellfire';
    const isLab = atmosphere === 'lab' || atmosphere === 'vault';
    return {
      x: Math.random(),
      y: Math.random(),
      vx: isHell ? (Math.random() - 0.5) * 0.015 : (Math.random() - 0.35) * 0.012,
      vy: isHell ? -(0.025 + Math.random() * 0.04) : (Math.random() - 0.5) * 0.008 - 0.005,
      size: isHell ? 1.6 + Math.random() * 2.8 : 1.1 + Math.random() * 1.8,
      alpha: isHell ? 0.35 + Math.random() * 0.5 : 0.16 + Math.random() * 0.28,
      phase: (i * 0.9) % (Math.PI * 2),
      color: isHell
        ? i % 3 === 0
          ? '#fde047'
          : i % 2 === 0
            ? '#fb923c'
            : '#ef4444'
        : isLab
          ? '#38bdf8'
          : '#e2e8f0',
    };
  });
}

const beamImageCache = new Map<string, HTMLImageElement>();

function getBeamImage(url: string): HTMLImageElement | null {
  let img = beamImageCache.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    beamImageCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawVfxCue(
  ctx: CanvasRenderingContext2D,
  cue: ActiveVfxCue,
  progress: number,
  w: number,
  h: number,
) {
  const x0 = cue.fromX * w;
  const y0 = cue.fromY * h;
  const x1 = cue.toX * w;
  const y1 = cue.toY * h;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const fade = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;

  ctx.save();

  // If the attacker has a real extracted beam sprite (Iron Man Unibeam, Repulsor Ray, M.O.D.O.K. Mind-Blast/Laser), render it directly!
  if (cue.beamSpriteUrl) {
    const beamImg = getBeamImage(cue.beamSpriteUrl);
    if (beamImg) {
      const isRepulsor = cue.beamSpriteUrl.includes('vfx_repulsor_beam');
      const isUnibeam = cue.beamSpriteUrl.includes('vfx_unibeam_beam');
      const beamThick = isUnibeam
        ? 56
        : isRepulsor
          ? 64
          : Math.min(64, Math.max(26, beamImg.naturalHeight * 0.72));
      const flareOffset = isRepulsor ? -beamThick * 0.42 : isUnibeam ? -beamThick * 0.28 : 0;
      const len = Math.max(60, Math.hypot(dx, dy) - flareOffset);
      const ang = Math.atan2(dy, dx);
      const beamAlpha = progress < 0.14 ? progress / 0.14 : fade;
      ctx.save();
      ctx.translate(x0, y0);
      ctx.rotate(ang);
      ctx.globalAlpha = beamAlpha;
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(beamImg, flareOffset, -beamThick / 2, len, beamThick);
      ctx.restore();
      ctx.restore();
      return;
    }
  }

  switch (cue.kind) {
    case 'hellfire_chain': {
      // Blazing whipping chain links from Ghost Rider to target
      const reach = Math.min(1, progress * 2.4);
      const segments = 14;
      const tipX = x0 + dx * reach;
      const tipY = y0 + dy * reach;

      ctx.strokeStyle = 'rgba(249, 115, 22, 0.38)';
      ctx.lineWidth = 14 * fade;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (let i = 1; i <= segments; i += 1) {
        const t = i / segments;
        const px = x0 + (tipX - x0) * t;
        const py = y0 + (tipY - y0) * t + Math.sin(t * Math.PI * 3 + progress * 18) * 16 * (1 - t * 0.4);
        ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.5 * fade;
      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = -progress * 90;
      ctx.stroke();
      ctx.setLineDash([]);

      // Embers along impact
      if (progress > 0.25) {
        const ep = (progress - 0.25) / 0.75;
        for (let i = 0; i < 14; i += 1) {
          const ang = (i / 14) * Math.PI * 2 + ep * 1.4;
          const dist = 12 + ep * 58;
          ctx.fillStyle = i % 2 === 0 ? `rgba(253,224,71,${fade})` : `rgba(249,115,22,${fade})`;
          ctx.beginPath();
          ctx.arc(x1 + Math.cos(ang) * dist, y1 + Math.sin(ang) * dist - ep * 18, 2.5 + (1 - ep) * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'hellfire_explosion':
    case 'soulfire_blast': {
      const r = 18 + progress * 92;
      const isSoul = cue.kind === 'soulfire_blast';
      const grad = ctx.createRadialGradient(x1, y1, r * 0.1, x1, y1, r);
      if (isSoul) {
        grad.addColorStop(0, `rgba(254,202,202,${0.85 * fade})`);
        grad.addColorStop(0.45, `rgba(220,38,38,${0.6 * fade})`);
        grad.addColorStop(1, 'rgba(69,10,10,0)');
      } else {
        grad.addColorStop(0, `rgba(254,240,138,${0.85 * fade})`);
        grad.addColorStop(0.5, `rgba(249,115,22,${0.55 * fade})`);
        grad.addColorStop(1, 'rgba(124,45,18,0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x1, y1, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isSoul ? `rgba(248,113,113,${0.85 * fade})` : `rgba(253,224,71,${0.85 * fade})`;
      ctx.lineWidth = 3 * fade;
      ctx.beginPath();
      ctx.ellipse(x1, y1 + 36, r * 0.9, r * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'repulsor_beam': {
      const beamAlpha = progress < 0.15 ? progress / 0.15 : fade;
      ctx.lineCap = 'round';
      ctx.strokeStyle = `${cue.colorHex}55`;
      ctx.lineWidth = 22 * beamAlpha;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      ctx.strokeStyle = cue.colorHex;
      ctx.lineWidth = 8 * beamAlpha;
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * beamAlpha;
      ctx.stroke();

      // Muzzle & target glow
      const mg = ctx.createRadialGradient(x0, y0, 2, x0, y0, 34);
      mg.addColorStop(0, `rgba(255,255,255,${beamAlpha})`);
      mg.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(x0, y0, 34, 0, Math.PI * 2);
      ctx.fill();

      const ig = ctx.createRadialGradient(x1, y1, 4, x1, y1, 52 + progress * 24);
      ig.addColorStop(0, `rgba(255,255,255,${beamAlpha})`);
      ig.addColorStop(0.5, `${cue.colorHex}${Math.round(beamAlpha * 160).toString(16).padStart(2, '0')}`);
      ig.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.arc(x1, y1, 52 + progress * 24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'missile_barrage': {
      for (let m = 0; m < 3; m += 1) {
        const localP = Math.max(0, Math.min(1, (progress - m * 0.14) / 0.6));
        if (localP <= 0) continue;
        const arc = (m - 1) * 46;
        const mx = x0 + dx * localP;
        const my = y0 + dy * localP + Math.sin(localP * Math.PI) * arc;
        // Smoke trail
        ctx.strokeStyle = `rgba(203,213,225,${0.4 * (1 - localP * 0.5)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0 + dx * 0.5, y0 + dy * 0.5 + arc, mx, my);
        ctx.stroke();

        if (localP < 0.85) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(mx, my, 5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const blast = (localP - 0.85) / 0.15;
          ctx.fillStyle = `rgba(249,115,22,${0.85 * (1 - blast * 0.4)})`;
          ctx.beginPath();
          ctx.arc(x1 + (m - 1) * 18, y1 + (m - 1) * 8, 12 + blast * 36, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'slash': {
      ctx.translate(x1, y1);
      for (let s = 0; s < 2; s += 1) {
        ctx.save();
        ctx.rotate((s === 0 ? -0.6 : 0.7) + progress * 0.5);
        ctx.strokeStyle = s === 0 ? `rgba(255,255,255,${fade})` : `${cue.colorHex}`;
        ctx.globalAlpha = fade;
        ctx.lineWidth = s === 0 ? 5 : 9;
        ctx.beginPath();
        ctx.arc(0, 0, 26 + progress * 34, -1.1, 1.1);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'arcane_bolt':
    case 'psychic_wave': {
      const count = 3;
      for (let i = 0; i < count; i += 1) {
        const ringP = Math.max(0, Math.min(1, progress * 1.25 - i * 0.18));
        if (ringP <= 0) continue;
        ctx.strokeStyle = cue.colorHex;
        ctx.globalAlpha = (1 - ringP) * 0.85;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(x1, y1, 12 + ringP * 70, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Traveling orb
      if (progress < 0.65) {
        const op = progress / 0.65;
        const ox = x0 + dx * op;
        const oy = y0 + dy * op - Math.sin(op * Math.PI) * 24;
        ctx.globalAlpha = 1;
        ctx.fillStyle = cue.colorHex;
        ctx.beginPath();
        ctx.arc(ox, oy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(ox, oy, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'web_shot': {
      ctx.strokeStyle = `rgba(241,245,249,${fade})`;
      ctx.lineWidth = 2.5;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1 + i * 10, y1 + i * 6);
        ctx.stroke();
      }
      if (progress > 0.3) {
        ctx.strokeStyle = `rgba(226,232,240,${fade * 0.85})`;
        ctx.lineWidth = 1.6;
        for (let r = 12; r <= 36; r += 12) {
          ctx.beginPath();
          ctx.arc(x1, y1, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      break;
    }

    case 'frost_shard':
    case 'acid_splash': {
      for (let i = 0; i < 8; i += 1) {
        const p = Math.min(1, progress * 1.4 - i * 0.04);
        if (p <= 0) continue;
        const tx = x0 + dx * p + (i - 3.5) * 8 * (1 - Math.abs(p - 0.5));
        const ty = y0 + dy * p + Math.sin(i * 1.8) * 16 * p;
        ctx.fillStyle = cue.colorHex;
        ctx.globalAlpha = fade;
        ctx.beginPath();
        if (cue.kind === 'frost_shard') {
          ctx.moveTo(tx - 6, ty - 2);
          ctx.lineTo(tx + 9, ty);
          ctx.lineTo(tx - 6, ty + 3);
        } else {
          ctx.arc(tx, ty, 3.5 + (i % 3) * 1.8, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      break;
    }

    case 'buff_aura':
    case 'heal_ring':
    case 'shield_pulse': {
      for (let i = 0; i < 3; i += 1) {
        const rp = Math.max(0, Math.min(1, progress * 1.2 - i * 0.16));
        if (rp <= 0) continue;
        const ry = y1 + 42 - rp * 98;
        ctx.strokeStyle = cue.colorHex;
        ctx.globalAlpha = (1 - rp) * 0.9;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(x1, ry, 34 + rp * 18, 10 + rp * 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'kinetic_impact':
    default: {
      const r = 10 + progress * 58;
      ctx.strokeStyle = cue.colorHex;
      ctx.globalAlpha = fade;
      ctx.lineWidth = 4 * fade;
      ctx.beginPath();
      ctx.arc(x1, y1, r, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        const len = 12 + progress * 46;
        ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : cue.colorHex;
        ctx.lineWidth = 2.5 * fade;
        ctx.beginPath();
        ctx.moveTo(x1 + Math.cos(a) * (len * 0.35), y1 + Math.sin(a) * (len * 0.35));
        ctx.lineTo(x1 + Math.cos(a) * len, y1 + Math.sin(a) * len);
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

export const VfxCanvas: React.FC<VfxCanvasProps> = ({ atmosphere, cues }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cuesRef = useRef<ActiveVfxCue[]>(cues);
  const particlesRef = useRef<AmbientParticle[]>(makeAmbientParticles(atmosphere));

  useEffect(() => {
    cuesRef.current = cues;
  }, [cues]);

  useEffect(() => {
    particlesRef.current = makeAmbientParticles(atmosphere);
  }, [atmosphere]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;

      ctx.clearRect(0, 0, w, h);

      // Subtle atmospheric particles (embers / dust / cryo drift)
      if (!prefersReduced) {
        for (const p of particlesRef.current) {
          p.x += p.vx * dt + Math.sin(now * 0.001 + p.phase) * 0.00018;
          p.y += p.vy * dt;
          if (p.y < -0.05) {
            p.y = 1.04;
            p.x = Math.random();
          }
          if (p.y > 1.06) p.y = -0.04;
          if (p.x < -0.05) p.x = 1.04;
          if (p.x > 1.05) p.x = -0.04;

          ctx.save();
          ctx.globalAlpha = p.alpha * (0.7 + 0.3 * Math.sin(now * 0.003 + p.phase));
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Active event-driven combat VFX cues
      for (const cue of cuesRef.current) {
        const progress = (now - cue.startedAt) / cue.durationMs;
        if (progress < 0 || progress > 1) continue;
        drawVfxCue(ctx, cue, progress, w, h);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 w-full h-full"
    />
  );
};
