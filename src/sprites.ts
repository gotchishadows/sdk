import {decodeBase64Data} from './metadata.js';

const palette = ['#000000', '#ffffff', '#ff00f0', '#ff46f4', '#ff0000', '#ff8000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#8000ff', '#ff00ff'] as const;
const hover = [0, 0, 0, 0, -1, -1, -1, -1, -1, -1, -1, -1, 0, 0, 0, 0];

export type SpriteRun = readonly [x: number, y: number, width: number, color: number];
export type SpriteFrames = readonly (readonly SpriteRun[])[];
type RealmFrames = readonly [SpriteFrames, SpriteFrames];

export interface ShadowSprite {
  readonly heads: RealmFrames;
  readonly legs: RealmFrames;
  readonly eyes: RealmFrames;
  readonly mouth: SpriteFrames;
  readonly pulse?: SpriteFrames;
  readonly eyeMotion: 'none' | 'lance' | 'prism';
}

export interface FrameOptions {
  realm?: 'shadow' | 'light';
  view?: 'portrait' | 'full';
  timeMs?: number;
  transparent?: boolean;
  animatePortraitLances?: boolean;
}

function decodeRecord(value: unknown): SpriteFrames {
  if (typeof value !== 'string' || !/^(?:[a-f0-9]{2})+$/i.test(value)) throw new Error('Invalid sprite record.');
  const bytes = Uint8Array.from(value.match(/../g)!, byte => parseInt(byte, 16));
  const frames: SpriteRun[][] = [];
  let offset = 1;
  for (let frame = 0; frame < bytes[0]; frame++) {
    if (offset + 2 > bytes.length) throw new Error('Invalid sprite frame length.');
    const length = (bytes[offset] << 8) | bytes[offset + 1];
    offset += 2;
    const end = offset + length;
    if (length % 4 || end > bytes.length) throw new Error('Invalid sprite frame length.');
    const runs: SpriteRun[] = [];
    while (offset < end) {
      const [x, y, width, color] = bytes.subarray(offset, offset + 4);
      if (!width || x + width > 26 || y >= 26 || color >= palette.length) throw new Error('Invalid sprite pixels.');
      runs.push([x, y, width, color]);
      offset += 4;
    }
    frames.push(runs);
  }
  if (!frames.length || offset !== bytes.length) throw new Error('Invalid sprite record length.');
  return frames;
}

function decodeRealms(value: unknown): RealmFrames {
  if (!Array.isArray(value) || value.length !== 2) throw new Error('Expected two sprite realms.');
  return [decodeRecord(value[0]), decodeRecord(value[1])];
}

/** Extract pixel runs from canonical onchain metadata without executing its interactive HTML. */
export function decodeShadowSprite(animationUrl: string): ShadowSprite {
  const html = decodeBase64Data(animationUrl, 'text/html');
  const packed = html.match(/const d=(\{[\s\S]*?\});/)?.[1];
  if (!packed) throw new Error('Canonical Shadow sprite records are unavailable.');
  const {h, l, e, m, b, p, r, n} = JSON.parse(packed.replace(/([{,])\s*([a-z]+):/g, '$1"$2":'));
  return {
    heads: decodeRealms(h), legs: decodeRealms(l), eyes: decodeRealms(e),
    mouth: decodeRecord(m), pulse: p === true ? decodeRecord(b) : undefined,
    eyeMotion: r === true ? 'prism' : n === true ? 'lance' : 'none',
  };
}

export function getSpriteFrame(sprite: ShadowSprite, options: FrameOptions = {}) {
  const realm = options.realm === 'light' ? 1 : 0;
  const full = options.view === 'full';
  const time = Number.isFinite(options.timeMs) ? Math.max(0, options.timeMs!) : 0;
  const legs = sprite.legs[realm];
  const eyes = sprite.eyes[realm];
  let eyesAt = 0;
  if (sprite.eyeMotion === 'prism' || (sprite.eyeMotion === 'lance' && options.animatePortraitLances && !full)) {
    eyesAt = Math.floor(time / 90) % eyes.length;
  } else if (sprite.eyeMotion === 'lance' && full && eyes.length > 1) {
    eyesAt = 1 + Math.floor(time / 90) % (eyes.length - 1);
  }
  const runs = [
    ...sprite.heads[realm][0], ...legs[full ? Math.floor(time / 150) % legs.length : 0],
    ...(sprite.pulse?.[Math.floor(time / 70) % sprite.pulse.length] ?? []),
    ...sprite.mouth[0], ...eyes[eyesAt],
  ];
  return {
    x: full ? 0 : 4,
    y: full ? 0 : -1,
    size: full ? 26 : 18,
    offsetY: full ? hover[Math.floor(time / 60) % hover.length] : 0,
    background: options.transparent ? null : palette[realm],
    runs: runs.map(([x, y, width, color]) => ({x, y, width, fill: palette[color]})),
  };
}

export function renderShadowSvg(sprite: ShadowSprite, options?: FrameOptions): string {
  const {x, y, size, offsetY, background, runs} = getSpriteFrame(sprite, options);
  const backdrop = background ? `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${background}"/>` : '';
  const pixels = runs.map(run => `<rect x="${run.x}" y="${run.y}" width="${run.width}" height="1" fill="${run.fill}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${x} ${y} ${size} ${size}" overflow="hidden" shape-rendering="crispEdges">${backdrop}<g transform="translate(0 ${offsetY})">${pixels}</g></svg>`;
}
