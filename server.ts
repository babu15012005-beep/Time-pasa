import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

const ALLOWED_KINDS = new Set(['post', 'reel', 'story', 'avatar']);
const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/avif',
]);
const ALLOWED_VIDEO_MIME = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/3gpp',
  'video/mov',
]);

const ALLOWED_IMAGE_FORMATS = 'jpg,jpeg,png,webp,gif,heic,heif,avif';
const ALLOWED_VIDEO_FORMATS = 'mp4,webm,mov,m4v,3gp';

const UID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_PATH_REGEX = /^timepass\/([a-zA-Z0-9_-]{1,128})\/(post|reel|story|avatar)\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/;

function loadFirebaseProjectId(): string {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: unknown };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certsExpiresAt > now && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error('Failed to fetch Firebase public signing certificates.');
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;

  cachedCerts = certs;
  certsExpiresAt = now + maxAgeSeconds * 1000;
  return certs;
}

function decodeBase64Url(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return Buffer.from(padded, 'base64');
}

async function verifyFirebaseIdToken(req: Request): Promise<string> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Server Firebase project ID is not configured.');
  }

  const authHeader = req.headers.authorization ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new Error('Missing Firebase authorization token.');
  }

  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid authorization token format.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: unknown;
    kid?: unknown;
  };
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Invalid token header.');
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown token signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isSignatureValid = verifier.verify(cert, decodeBase64Url(signatureB64));
  if (!isSignatureValid) {
    throw new Error('Invalid token signature.');
  }

  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: unknown;
    iss?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    auth_time?: unknown;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || !UID_REGEX.test(payload.sub)) {
    throw new Error('Token subject is invalid.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new Error('Token issued-at time is invalid.');
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 60) {
    throw new Error('Token auth_time is invalid.');
  }

  return payload.sub;
}

function getCloudinaryConfig(): { cloudName: string; apiKey: string; apiSecret: string } | null {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME ?? '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY ?? '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET ?? '').trim();
  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }
  return { cloudName, apiKey, apiSecret };
}

function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  const stringToSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${stringToSign}${apiSecret}`).digest('hex');
}

async function destroyCloudinaryAsset(
  config: { cloudName: string; apiKey: string; apiSecret: string },
  publicId: string,
  resourceType: 'image' | 'video'
): Promise<string> {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ public_id: publicId, timestamp }, config.apiSecret);
  const formBody = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: config.apiKey,
    signature,
  });

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${resourceType}/destroy`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody.toString(),
    }
  );

  if (!response.ok) {
    throw new Error(`Cloudinary delete failed (${response.status}).`);
  }

  const data = (await response.json()) as { result?: unknown };
  return typeof data.result === 'string' ? data.result : 'unknown';
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/media/sign', async (req: Request, res: Response) => {
    let uid: string;
    try {
      uid = await verifyFirebaseIdToken(req);
    } catch {
      res.status(401).json({ error: 'Please sign in to upload media.' });
      return;
    }

    const config = getCloudinaryConfig();
    if (!config) {
      res.status(503).json({
        error:
          'Cloudinary secrets are missing on the server. Ensure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are set in Secrets and restart the server.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      kind?: unknown;
      resourceType?: unknown;
      contentType?: unknown;
      size?: unknown;
    };

    const kind = typeof body.kind === 'string' ? body.kind.trim() : '';
    if (!ALLOWED_KINDS.has(kind)) {
      res.status(400).json({ error: 'Invalid upload kind.' });
      return;
    }

    const resourceType = body.resourceType === 'video' ? 'video' : body.resourceType === 'image' ? 'image' : '';
    if (!resourceType || (kind === 'avatar' && resourceType !== 'image')) {
      res.status(400).json({ error: 'Invalid media resource type.' });
      return;
    }

    const contentType = typeof body.contentType === 'string' ? body.contentType.trim().toLowerCase() : '';
    if (contentType) {
      const mimeOk =
        resourceType === 'video'
          ? ALLOWED_VIDEO_MIME.has(contentType)
          : ALLOWED_IMAGE_MIME.has(contentType);
      if (!mimeOk) {
        res.status(400).json({ error: 'Unsupported media file type.' });
        return;
      }
    }

    if (typeof body.size === 'number' && Number.isFinite(body.size)) {
      const maxBytes =
        kind === 'avatar' ? MAX_AVATAR_BYTES : resourceType === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (body.size <= 0 || body.size > maxBytes) {
        res.status(400).json({ error: 'File size exceeds the allowed limit.' });
        return;
      }
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `timepass/${uid}/${kind}`;
    const publicId = `${kind}_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
    const allowedFormats = resourceType === 'video' ? ALLOWED_VIDEO_FORMATS : ALLOWED_IMAGE_FORMATS;

    const signature = signCloudinaryParams(
      {
        allowed_formats: allowedFormats,
        folder,
        public_id: publicId,
        timestamp,
      },
      config.apiSecret
    );

    res.status(200).json({
      cloudName: config.cloudName,
      apiKey: config.apiKey,
      timestamp,
      signature,
      folder,
      publicId,
      allowedFormats,
      resourceType,
      uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${resourceType}/upload`,
    });
  });

  app.post('/api/media/delete', async (req: Request, res: Response) => {
    let uid: string;
    try {
      uid = await verifyFirebaseIdToken(req);
    } catch {
      res.status(401).json({ error: 'Please sign in to delete media.' });
      return;
    }

    const config = getCloudinaryConfig();
    if (!config) {
      res.status(503).json({ error: 'Cloudinary secrets are missing on the server.' });
      return;
    }

    const body = (req.body ?? {}) as { storagePath?: unknown; resourceType?: unknown };
    const storagePath = typeof body.storagePath === 'string' ? body.storagePath.trim() : '';
    const match = storagePath.match(SAFE_PATH_REGEX);
    if (!match) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }

    const ownerUid = match[1];
    if (ownerUid !== uid) {
      res.status(403).json({ error: 'You can only delete your own media.' });
      return;
    }

    const requestedType =
      body.resourceType === 'video' ? 'video' : body.resourceType === 'image' ? 'image' : null;

    try {
      const firstType: 'image' | 'video' = requestedType ?? 'image';
      let result = await destroyCloudinaryAsset(config, storagePath, firstType);
      if (result === 'not found' && !requestedType) {
        result = await destroyCloudinaryAsset(config, storagePath, 'video');
      }
      res.status(200).json({ ok: true, result });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete media.';
      res.status(502).json({ error: message });
    }
  });

  // Unknown API routes always return JSON 404 instead of SPA HTML.
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TIME PASS server listening on port ${PORT}`);
  });
}

void startServer();
