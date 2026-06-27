export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const inverseLerp = (start: number, end: number, value: number): number => {
  if (start === end) {
    return 0;
  }

  return clamp((value - start) / (end - start), 0, 1);
};

export const lerp = (start: number, end: number, amount: number): number =>
  start + (end - start) * amount;

export const lerpColor = (from: number, to: number, amount: number): number => {
  const a = clamp(amount, 0, 1);
  const fr = (from >> 16) & 255;
  const fg = (from >> 8) & 255;
  const fb = from & 255;
  const tr = (to >> 16) & 255;
  const tg = (to >> 8) & 255;
  const tb = to & 255;

  return (
    (Math.round(lerp(fr, tr, a)) << 16) |
    (Math.round(lerp(fg, tg, a)) << 8) |
    Math.round(lerp(fb, tb, a))
  );
};

export const distanceToSegment = (
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number => {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const abLengthSq = abx * abx + aby * aby;

  if (abLengthSq === 0) {
    return Math.hypot(px - ax, py - ay);
  }

  const t = clamp((apx * abx + apy * aby) / abLengthSq, 0, 1);
  const closestX = ax + abx * t;
  const closestY = ay + aby * t;

  return Math.hypot(px - closestX, py - closestY);
};

export const closestPointOnSegment = (
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { x: number; y: number } => {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const abLengthSq = abx * abx + aby * aby;

  if (abLengthSq === 0) {
    return { x: ax, y: ay };
  }

  const t = clamp((apx * abx + apy * aby) / abLengthSq, 0, 1);
  return {
    x: ax + abx * t,
    y: ay + aby * t,
  };
};

export const formatAltitude = (meters: number): string => {
  return `${Math.max(0, Math.floor(meters)).toLocaleString('en-US')}m`;
};
