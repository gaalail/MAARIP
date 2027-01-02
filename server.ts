import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type AssetCategory =
  | 'ability_icons'
  | 'advisor_portraits'
  | 'backgrounds'
  | 'agent_heads'
  | 'agent_hair';

interface CategoryConfig {
  key: AssetCategory;
  label: string;
  shortLabel: string;
  folder: string;
}

interface AssetItem {
  id: string;
  name: string;
  displayName: string;
  category: AssetCategory;
  relativePath: string;
  url: string;
  format: string;
  sizeBytes: number;
  width: number;
  height: number;
  isNamed: boolean;
}

interface ExcludedBinary {
  path: string;
  reason: string;
  sizeBytes: number;
}

const SORTED_ROOT = path.resolve(__dirname, 'Sorted');
const DIST_ROOT = path.resolve(__dirname, 'dist');

const CATEGORY_CONFIGS: CategoryConfig[] = [
  {
    key: 'ability_icons',
    label: 'Ability & Action Icons',
    shortLabel: 'Abilities',
    folder: 'Ability_Icons',
  },
  {
    key: 'advisor_portraits',
    label: 'Advisor Portraits',
    shortLabel: 'Advisors',
    folder: 'Advisor_Portraits',
  },
  {
    key: 'backgrounds',
    label: 'Tactical Backgrounds',
    shortLabel: 'Arenas',
    folder: 'Backgrounds',
  },
  {
    key: 'agent_heads',
    label: 'Agent Creator Heads',
    shortLabel: 'Heads',
    folder: 'Agent_Creator/Heads',
  },
  {
    key: 'agent_hair',
    label: 'Agent Creator Hair',
    shortLabel: 'Hair',
    folder: 'Agent_Creator/Hair',
  },
];

const FRIENDLY_NAMES = new Map<string, string>([
  ['BenUrichAdvisor.jpg', 'Ben Urich'],
  ['CAWWIIAdvisor.jpg', 'Captain America (WWII)'],
  ['MockingbirdAdvisor.jpg', 'Mockingbird'],
  ['MrFAdvisor.jpg', 'Mister Fantastic'],
  ['Amulet of Ashake Action Icon.png', 'Amulet of Ashake'],
  ['Battle Staves Action Icon.png', 'Battle Staves'],
  ['Defensive Web Shooter Action Icon.png', 'Defensive Web Shooter'],
  ['First Shield Action Icon.png', 'First Shield'],
  ['Intel Goggles Action Icon.png', 'Intel Goggles'],
  ['Neurowipe Action Icon.png', 'Neurowipe'],
  ['Vibra-Claw Action Icon.png', 'Vibra-Claw'],
  ['Char Hair (F).png', 'Agent Hair (F)'],
  ['Char Hair (M) #1.png', 'Agent Hair (M) #1'],
  ['boa0001_hd.png', 'Helicarrier Deck (HD)'],
]);

function readPngDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 24) return { width: 0, height: 0 };
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
    return { width: 0, height: 0 };
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function readJpegDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return { width: 0, height: 0 };
  }
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    // Skip padding bytes
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2) break;
    offset += 2 + segLen;
  }
  return { width: 0, height: 0 };
}

function readImageDimensions(filePath: string, ext: string): { width: number; height: number } {
  try {
    // Only read head of file for fast header parsing
    const fd = fs.openSync(filePath, 'r');
    const stat = fs.fstatSync(fd);
    const readLen = Math.min(stat.size, ext === '.png' ? 32 : 65536);
    const buf = Buffer.allocUnsafe(readLen);
    fs.readSync(fd, buf, 0, readLen, 0);
    fs.closeSync(fd);
    if (ext === '.png') return readPngDimensions(buf);
    if (ext === '.jpg' || ext === '.jpeg') return readJpegDimensions(buf);
    return { width: 0, height: 0 };
  } catch {
    return { width: 0, height: 0 };
  }
}

function detectNamedAsset(filename: string): boolean {
  if (FRIENDLY_NAMES.has(filename)) return true;
  const stem = filename.replace(/\.[^.]+$/, '');
  return /[A-Z][a-z]{2,}/.test(stem) || stem.includes(' ');
}

function safeStatSize(relPath: string): number {
  try {
    return fs.statSync(path.resolve(__dirname, relPath)).size;
  } catch {
    return 0;
  }
}

function buildManifest() {
  const assets: AssetItem[] = [];
  const categories = CATEGORY_CONFIGS.map((cfg) => {
    const dirPath = path.join(SORTED_ROOT, cfg.folder);
    let files: string[] = [];
    if (fs.existsSync(dirPath)) {
      files = fs
        .readdirSync(dirPath)
        .filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f))
        .sort((a, b) => a.localeCompare(b));
    }

    let totalBytes = 0;
    let namedCount = 0;

    for (const filename of files) {
      const fullPath = path.join(dirPath, filename);
      const stat = fs.statSync(fullPath);
      const ext = path.extname(filename).toLowerCase();
      const { width, height } = readImageDimensions(fullPath, ext);
      const isNamed = detectNamedAsset(filename);
      if (isNamed) namedCount += 1;
      totalBytes += stat.size;

      const relPath = `${cfg.folder}/${filename}`;
      const encodedUrl = `/assets/${cfg.folder
        .split('/')
        .map(encodeURIComponent)
        .join('/')}/${encodeURIComponent(filename)}`;

      const stem = filename.replace(/\.[^.]+$/, '');
      const displayName = FRIENDLY_NAMES.get(filename) ?? stem;

      assets.push({
        id: `${cfg.key}:${filename}`,
        name: filename,
        displayName,
        category: cfg.key,
        relativePath: `Sorted/${relPath}`,
        url: encodedUrl,
        format: ext.replace('.', '').toUpperCase(),
        sizeBytes: stat.size,
        width,
        height,
        isNamed,
      });
    }

    return {
      key: cfg.key,
      label: cfg.label,
      shortLabel: cfg.shortLabel,
      folder: `Sorted/${cfg.folder}`,
      count: files.length,
      namedCount,
      totalBytes,
    };
  });

  // Sort named assets first within each category? Keep deterministic filename order on server
  const totalBytes = categories.reduce((acc, c) => acc + c.totalBytes, 0);

  const excludedCandidates: Array<{ path: string; reason: string }> = [
    {
      path: 'MAA Redux.exe',
      reason: 'Compiled Windows x86_64 Unity player binary — cannot execute in Linux/browser runtime.',
    },
    {
      path: 'D3D12/D3D12Core.dll',
      reason: 'Direct3D 12 Windows graphics library — not supported in browser environments.',
    },
    {
      path: 'Plugins/x86_64/lib_burst_generated.dll',
      reason: 'Native Windows Unity Burst AOT plugin DLL without source code.',
    },
    {
      path: 'Plugins/x86_64/libonigwrap.dll',
      reason: 'Native Windows regex wrapper plugin DLL.',
    },
    {
      path: 'Resources/unity default resources',
      reason: 'Compiled binary Unity engine resource pack.',
    },
    {
      path: 'Cache/-1260680456.dat',
      reason: 'Opaque 67-byte runtime cache entry.',
    },
    {
      path: 'Cache/745649246.dat',
      reason: 'Opaque 67-byte runtime cache entry.',
    },
    {
      path: 'Cache/918745634.dat',
      reason: 'Opaque 67-byte runtime cache entry.',
    },
  ];

  const excludedBinaries: ExcludedBinary[] = excludedCandidates
    .map((item) => ({
      ...item,
      sizeBytes: safeStatSize(item.path),
    }))
    .filter((item) => item.sizeBytes > 0);

  let unityAssemblies: string[] = [];
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'ScriptingAssemblies.json'), 'utf-8');
    const parsed = JSON.parse(raw) as { names?: string[] };
    if (Array.isArray(parsed.names)) unityAssemblies = parsed.names;
  } catch {
    unityAssemblies = [];
  }

  let runtimeHooks: Array<{
    assemblyName: string;
    className: string;
    methodName: string;
    isUnityClass: boolean;
  }> = [];
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'RuntimeInitializeOnLoads.json'), 'utf-8');
    const parsed = JSON.parse(raw) as {
      root?: Array<{
        assemblyName: string;
        className: string;
        methodName: string;
        isUnityClass: boolean;
      }>;
    };
    if (Array.isArray(parsed.root)) runtimeHooks = parsed.root;
  } catch {
    runtimeHooks = [];
  }

  return {
    assets,
    meta: {
      totalAssets: assets.length,
      totalBytes,
      categories,
      excludedBinaries,
      unityAssemblies,
      runtimeHooks,
    },
  };
}

let cachedManifest = buildManifest();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, assets: cachedManifest.meta.totalAssets });
  });

  app.get('/api/manifest', (_req, res) => {
    res.json(cachedManifest);
  });

  app.post('/api/manifest/refresh', (_req, res) => {
    cachedManifest = buildManifest();
    res.json(cachedManifest.meta);
  });

  // Serve real extracted game artwork directly from /Sorted
  app.use(
    '/assets',
    express.static(SORTED_ROOT, {
      maxAge: '1h',
      fallthrough: false,
      dotfiles: 'ignore',
    }),
  );

  // Error handler for missing static assets under /assets
  app.use('/assets', (_err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(404).json({ error: 'Asset not found' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, host: '0.0.0.0', port: PORT },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_ROOT));
    app.use((_req, res) => {
      res.sendFile(path.join(DIST_ROOT, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[MAA Redux Web] Server running at http://0.0.0.0:${PORT} (${cachedManifest.meta.totalAssets} assets indexed)`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
