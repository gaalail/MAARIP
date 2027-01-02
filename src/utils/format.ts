import type { AgentClass, AgentConfig, AssetItem, TacticalLoadout } from '../types';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface AgentClassMeta {
  name: AgentClass;
  color: string;
  accentHex: string;
  badgeBg: string;
  badgeBorder: string;
  role: string;
}

export const AGENT_CLASSES: AgentClassMeta[] = [
  {
    name: 'Generalist',
    color: 'text-slate-200',
    accentHex: '#94a3b8',
    badgeBg: 'bg-slate-600/30',
    badgeBorder: 'border-slate-400/50',
    role: 'Balanced',
  },
  {
    name: 'Blaster',
    color: 'text-sky-300',
    accentHex: '#38bdf8',
    badgeBg: 'bg-sky-600/25',
    badgeBorder: 'border-sky-400/50',
    role: 'Ranged Crit',
  },
  {
    name: 'Bruiser',
    color: 'text-rose-300',
    accentHex: '#fb7185',
    badgeBg: 'bg-rose-600/25',
    badgeBorder: 'border-rose-400/50',
    role: 'Enraged Melee',
  },
  {
    name: 'Infiltrator',
    color: 'text-violet-300',
    accentHex: '#a78bfa',
    badgeBg: 'bg-violet-600/25',
    badgeBorder: 'border-violet-400/50',
    role: 'Counter Tact',
  },
  {
    name: 'Scrapper',
    color: 'text-amber-300',
    accentHex: '#fbbf24',
    badgeBg: 'bg-amber-600/25',
    badgeBorder: 'border-amber-400/50',
    role: 'Double Strike',
  },
  {
    name: 'Tactician',
    color: 'text-emerald-300',
    accentHex: '#34d399',
    badgeBg: 'bg-emerald-600/25',
    badgeBorder: 'border-emerald-400/50',
    role: 'Extra Turn',
  },
];

export function getClassMeta(agentClass: AgentClass): AgentClassMeta {
  return AGENT_CLASSES.find((c) => c.name === agentClass) ?? AGENT_CLASSES[0];
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
}

export async function renderAgentToCanvas(
  canvas: HTMLCanvasElement,
  config: AgentConfig,
  headAsset: AssetItem | undefined,
  hairAsset: AssetItem | undefined,
  bgAsset: AssetItem | undefined,
  size = 320,
): Promise<void> {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, size, size);

  const classMeta = getClassMeta(config.agentClass);

  // Backdrop
  if (config.backdropMode === 'arena' && bgAsset) {
    try {
      const bgImg = await loadImage(bgAsset.url);
      const scale = Math.max(size / bgImg.width, size / bgImg.height);
      const drawW = bgImg.width * scale;
      const drawH = bgImg.height * scale;
      ctx.drawImage(bgImg, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
      const grad = ctx.createRadialGradient(
        size * 0.5,
        size * 0.45,
        size * 0.1,
        size * 0.5,
        size * 0.5,
        size * 0.72,
      );
      grad.addColorStop(0, 'rgba(9, 13, 22, 0.15)');
      grad.addColorStop(1, 'rgba(6, 10, 18, 0.78)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    } catch {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, size, size);
    }
  } else if (config.backdropMode === 'shield') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#10243d');
    grad.addColorStop(0.55, '#0c1829');
    grad.addColorStop(1, '#080e18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1;
    const step = size / 10;
    for (let i = 1; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();
    }
  }

  // Sprite coordinate space: map 50px reference sprite to ~68% of canvas
  const baseUnit = size * 0.66;
  const cx = size * 0.5;
  const cy = size * 0.5;

  const drawLayer = async (
    asset: AssetItem | undefined,
    transform: AgentConfig['headTransform'],
    filter?: string,
  ) => {
    if (!asset) return;
    const img = await loadImage(asset.url);
    const refScale = baseUnit / 50;
    const w = img.width * refScale * transform.scale;
    const h = img.height * refScale * transform.scale;
    const tx = cx + (transform.x / 50) * baseUnit;
    const ty = cy + (transform.y / 50) * baseUnit;

    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(transform.flipX ? -1 : 1, 1);
    if (filter) ctx.filter = filter;
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  };

  try {
    await drawLayer(headAsset, config.headTransform);
  } catch {
    // ignore missing head
  }
  try {
    const filter = `hue-rotate(${config.hairHue}deg) saturate(${config.hairSaturation}%) brightness(${config.hairBrightness}%)`;
    await drawLayer(hairAsset, config.hairTransform, filter);
  } catch {
    // ignore missing hair
  }

  // Scanlines matching Advisor Portraits aesthetic
  if (config.scanlines) {
    ctx.fillStyle = 'rgba(2, 6, 14, 0.28)';
    for (let y = 0; y < size; y += 4) {
      ctx.fillRect(0, y, size, 2);
    }
  }

  // Frame & callsign strip
  if (config.showFrame) {
    ctx.strokeStyle = classMeta.accentHex;
    ctx.lineWidth = Math.max(2, size * 0.012);
    ctx.strokeRect(
      ctx.lineWidth / 2,
      ctx.lineWidth / 2,
      size - ctx.lineWidth,
      size - ctx.lineWidth,
    );

    const barH = Math.round(size * 0.14);
    ctx.fillStyle = 'rgba(5, 9, 17, 0.82)';
    ctx.fillRect(0, size - barH, size, barH);
    ctx.fillStyle = classMeta.accentHex;
    ctx.fillRect(0, size - barH, size, 2);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${Math.round(size * 0.055)}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(config.callsign.toUpperCase() || 'AGENT', size * 0.05, size - barH * 0.5);

    ctx.fillStyle = classMeta.accentHex;
    ctx.font = `600 ${Math.round(size * 0.036)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(config.agentClass.toUpperCase(), size * 0.95, size - barH * 0.5);
    ctx.textAlign = 'left';
  }
}

export async function downloadLoadoutCardPng(
  loadout: TacticalLoadout,
  agent: AgentConfig | undefined,
  assetsById: Map<string, AssetItem>,
): Promise<void> {
  const width = 960;
  const height = 540;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  const bg = assetsById.get(loadout.backgroundId);
  if (bg) {
    try {
      const bgImg = await loadImage(bg.url);
      const scale = Math.max(width / bgImg.width, height / bgImg.height);
      ctx.drawImage(
        bgImg,
        (width - bgImg.width * scale) / 2,
        (height - bgImg.height * scale) / 2,
        bgImg.width * scale,
        bgImg.height * scale,
      );
    } catch {
      ctx.fillStyle = '#090d14';
      ctx.fillRect(0, 0, width, height);
    }
  } else {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, width, height);
  }

  // Dramatic vignette
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(6, 10, 18, 0.72)');
  grad.addColorStop(0.5, 'rgba(6, 10, 18, 0.25)');
  grad.addColorStop(1, 'rgba(5, 8, 15, 0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Mission header
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 13px Inter, system-ui, sans-serif';
  ctx.fillText('S.H.I.E.L.D. TACTICAL DEPLOYMENT', 32, 36);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px Inter, system-ui, sans-serif';
  ctx.fillText(loadout.missionTitle || 'Operation Redux', 32, 68);

  // Advisor comms card top-right
  const advisor = assetsById.get(loadout.advisorId);
  if (advisor) {
    ctx.fillStyle = 'rgba(9, 14, 24, 0.85)';
    ctx.fillRect(width - 340, 22, 310, 96);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(width - 340, 22, 310, 96);
    try {
      const advImg = await loadImage(advisor.url);
      ctx.drawImage(advImg, width - 332, 30, 80, 80);
    } catch {
      // ignore
    }
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    ctx.fillText(advisor.displayName.toUpperCase(), width - 240, 44);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    const words = loadout.briefingLine.split(' ');
    let line = '';
    let y = 66;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 195) {
        ctx.fillText(line, width - 240, y);
        line = w;
        y += 16;
        if (y > 106) break;
      } else {
        line = test;
      }
    }
    if (line && y <= 106) ctx.fillText(line, width - 240, y);
  }

  // Bottom HUD bar with Agent Portrait + 4 Ability Slots
  ctx.fillStyle = 'rgba(7, 11, 20, 0.88)';
  ctx.fillRect(24, height - 134, width - 48, 110);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, height - 134, width - 48, 110);

  if (agent) {
    const portraitCanvas = document.createElement('canvas');
    await renderAgentToCanvas(
      portraitCanvas,
      agent,
      assetsById.get(agent.headId),
      assetsById.get(agent.hairId),
      assetsById.get(agent.backgroundId),
      180,
    );
    ctx.drawImage(portraitCanvas, 38, height - 122, 86, 86);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 18px Inter, system-ui, sans-serif';
    ctx.fillText(agent.callsign.toUpperCase(), 140, height - 88);
    ctx.fillStyle = getClassMeta(agent.agentClass).accentHex;
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText(agent.agentClass.toUpperCase(), 140, height - 66);
  }

  // 4 Ability icons
  for (let i = 0; i < 4; i++) {
    const slotX = width - 388 + i * 88;
    const slotY = height - 118;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(slotX, slotY, 74, 74);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(slotX, slotY, 74, 74);

    const icon = assetsById.get(loadout.slots[i]);
    if (icon) {
      try {
        const iconImg = await loadImage(icon.url);
        ctx.drawImage(iconImg, slotX + 4, slotY + 4, 66, 66);
      } catch {
        // ignore
      }
    }
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.fillText(`0${i + 1}`, slotX + 4, slotY + 86);
  }

  const link = document.createElement('a');
  link.download = `${(loadout.missionTitle || 'maa-loadout').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function triggerAssetDownload(asset: AssetItem): void {
  const link = document.createElement('a');
  link.href = asset.url;
  link.download = asset.suggestedFilename || asset.name;
  link.click();
}

export const STORAGE_KEYS = {
  roster: 'maa_redux_agent_roster_v1',
  loadout: 'maa_redux_tactical_loadout_v1',
};

export function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeLocalJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}
