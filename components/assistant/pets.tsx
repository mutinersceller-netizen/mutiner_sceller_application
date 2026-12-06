'use client';
import { useId } from 'react';
import type { L10n } from '@/lib/types';

export type PetId = 'cat' | 'dog' | 'hamster' | 'ferret' | 'parakeet';

export const PETS: { id: PetId; name: L10n }[] = [
  { id: 'cat', name: { es: 'Gato', en: 'Cat' } },
  { id: 'dog', name: { es: 'Perro', en: 'Dog' } },
  { id: 'hamster', name: { es: 'Hámster', en: 'Hamster' } },
  { id: 'ferret', name: { es: 'Hurón', en: 'Ferret' } },
  { id: 'parakeet', name: { es: 'Perico', en: 'Parakeet' } },
];

/**
 * Soft-3D ("clay") avatars built only from the brand palette:
 * white/lavender fur, electric-purple accents, deep-indigo eyes, with volume from
 * radial gradients, a contact shadow, glossy eye highlights and a top-left key light.
 * Gradient ids are unique per instance so several avatars can share a page.
 */
function Defs({ u }: { u: string }) {
  return (
    <defs>
      {/* backdrop disc */}
      <radialGradient id={`${u}bg`} cx="35%" cy="28%" r="80%">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="0.55" stopColor="#EEF0FF" />
        <stop offset="1" stopColor="#D9DBFF" />
      </radialGradient>
      {/* clay fur: lit from top-left, lavender in the shade */}
      <radialGradient id={`${u}fur`} cx="38%" cy="30%" r="75%">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="0.6" stopColor="#F4F4FF" />
        <stop offset="1" stopColor="#CFD1F4" />
      </radialGradient>
      {/* electric purple, with depth */}
      <radialGradient id={`${u}pur`} cx="35%" cy="30%" r="80%">
        <stop offset="0" stopColor="#A49EFF" />
        <stop offset="0.55" stopColor="#6C63FF" />
        <stop offset="1" stopColor="#4F46E5" />
      </radialGradient>
      {/* deep indigo, glossy */}
      <radialGradient id={`${u}ink`} cx="35%" cy="30%" r="75%">
        <stop offset="0" stopColor="#4A4E8C" />
        <stop offset="1" stopColor="#16193B" />
      </radialGradient>
      <radialGradient id={`${u}blush`} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#6C63FF" stopOpacity="0.45" />
        <stop offset="1" stopColor="#6C63FF" stopOpacity="0" />
      </radialGradient>
      <filter id={`${u}lift`} x="-20%" y="-20%" width="140%" height="150%">
        <feDropShadow dx="0" dy="1.6" stdDeviation="1.3" floodColor="#16193B" floodOpacity="0.22" />
      </filter>
      <filter id={`${u}soft`} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="1.1" />
      </filter>
    </defs>
  );
}

/** Glossy eye: indigo sphere + two catch-lights. */
function Eye({ u, cx, cy, r = 2.2 }: { u: string; cx: number; cy: number; r?: number }) {
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={r} ry={r * 1.12} fill={`url(#${u}ink)`} />
      <circle cx={cx - r * 0.35} cy={cy - r * 0.42} r={r * 0.36} fill="#FFFFFF" />
      <circle cx={cx + r * 0.38} cy={cy + r * 0.35} r={r * 0.16} fill="#FFFFFF" opacity="0.8" />
    </g>
  );
}

/** Key-light sheen on the top-left of the head. */
function Sheen({ u, cx, cy, rx = 5, ry = 2.4 }: { u: string; cx: number; cy: number; rx?: number; ry?: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#FFFFFF" opacity="0.75" filter={`url(#${u}soft)`} transform={`rotate(-18 ${cx} ${cy})`} />;
}

function Face({ id, u }: { id: PetId; u: string }) {
  const fur = `url(#${u}fur)`;
  const pur = `url(#${u}pur)`;
  const blush = `url(#${u}blush)`;
  const line = { stroke: '#16193B', strokeLinecap: 'round' as const, fill: 'none' };
  switch (id) {
    case 'cat':
      return (
        <g filter={`url(#${u}lift)`}>
          <path d="M13.2 23 C12.6 16.4 13.8 11.6 16.1 10.1 C18.6 11.2 21.6 14.4 23.2 17.6 Z" fill={fur} />
          <path d="M34.8 23 C35.4 16.4 34.2 11.6 31.9 10.1 C29.4 11.2 26.4 14.4 24.8 17.6 Z" fill={fur} />
          <path d="M15.4 19.4 C15.2 16.2 15.8 13.6 16.8 12.8 C18.2 13.6 19.8 15.4 20.7 17.2 Z" fill={pur} />
          <path d="M32.6 19.4 C32.8 16.2 32.2 13.6 31.2 12.8 C29.8 13.6 28.2 15.4 27.3 17.2 Z" fill={pur} />
          <ellipse cx="24" cy="26.6" rx="12.8" ry="11.2" fill={fur} />
          <Sheen u={u} cx={18.5} cy={19.8} />
          <ellipse cx="16.2" cy="30" rx="2.8" ry="1.7" fill={blush} />
          <ellipse cx="31.8" cy="30" rx="2.8" ry="1.7" fill={blush} />
          <ellipse cx="24" cy="30.4" rx="5.2" ry="3.6" fill="#FFFFFF" />
          <Eye u={u} cx={19.2} cy={25.2} />
          <Eye u={u} cx={28.8} cy={25.2} />
          <path d="M22.5 28.5 q1.5 -0.7 3 0 q-0.4 1.4 -1.5 1.7 q-1.1 -0.3 -1.5 -1.7 Z" fill={pur} />
          <path d="M24 30.2 q-0.3 1.5 -2 1.4 M24 30.2 q0.3 1.5 2 1.4" {...line} strokeWidth="0.95" />
          <path d="M10.8 27.6 l5 0.5 M11 30.6 l4.8 -0.8 M37.2 27.6 l-5 0.5 M37 30.6 l-4.8 -0.8" {...line} strokeWidth="0.8" opacity="0.45" />
        </g>
      );
    case 'dog':
      return (
        <g filter={`url(#${u}lift)`}>
          <path d="M14.2 16.2 C9.6 16.8 8.4 26 10.6 30.8 C12.6 33.6 15.6 29.8 16.6 22.4 Z" fill={pur} />
          <path d="M33.8 16.2 C38.4 16.8 39.6 26 37.4 30.8 C35.4 33.6 32.4 29.8 31.4 22.4 Z" fill={pur} />
          <ellipse cx="24" cy="25.4" rx="11.4" ry="11.8" fill={fur} />
          <ellipse cx="28.6" cy="22" rx="4" ry="3.4" fill={pur} opacity="0.22" />
          <Sheen u={u} cx={18.6} cy={18.4} />
          <ellipse cx="24" cy="30.6" rx="6.8" ry="5" fill="#FFFFFF" />
          <Eye u={u} cx={19.4} cy={23.6} />
          <Eye u={u} cx={28.6} cy={23.6} />
          <ellipse cx="24" cy="28.4" rx="2.8" ry="2" fill={`url(#${u}ink)`} />
          <ellipse cx="23.2" cy="27.8" rx="0.9" ry="0.5" fill="#FFFFFF" opacity="0.85" />
          <path d="M24 30.4 v1.4 M24 31.8 q-1.4 1.1 -2.6 0.3 M24 31.8 q1.4 1.1 2.6 0.3" {...line} strokeWidth="0.95" />
          <ellipse cx="24" cy="33.7" rx="1.5" ry="1.3" fill={pur} />
        </g>
      );
    case 'hamster':
      return (
        <g filter={`url(#${u}lift)`}>
          <circle cx="14.8" cy="16.4" r="4.2" fill={fur} />
          <circle cx="33.2" cy="16.4" r="4.2" fill={fur} />
          <circle cx="14.9" cy="16.6" r="2.3" fill={pur} />
          <circle cx="33.1" cy="16.6" r="2.3" fill={pur} />
          <ellipse cx="24" cy="27.6" rx="14.2" ry="11.6" fill={fur} />
          <Sheen u={u} cx={17.6} cy={20.2} rx={5.6} />
          <ellipse cx="24" cy="30.6" rx="8.4" ry="6.6" fill="#FFFFFF" />
          <ellipse cx="15.2" cy="30.4" rx="3.6" ry="2.6" fill={blush} />
          <ellipse cx="32.8" cy="30.4" rx="3.6" ry="2.6" fill={blush} />
          <Eye u={u} cx={19.4} cy={25.2} r={2} />
          <Eye u={u} cx={28.6} cy={25.2} r={2} />
          <ellipse cx="24" cy="28.3" rx="1.3" ry="0.95" fill={pur} />
          <path d="M24 29.3 v1 M24 30.3 q-1.2 0.9 -2.2 0.2 M24 30.3 q1.2 0.9 2.2 0.2" {...line} strokeWidth="0.85" />
          <rect x="23" y="30.6" width="2" height="1.9" rx="0.45" fill="#FFFFFF" stroke="#16193B" strokeWidth="0.55" />
        </g>
      );
    case 'ferret':
      return (
        <g filter={`url(#${u}lift)`}>
          <circle cx="16.4" cy="15.2" r="3.5" fill={fur} />
          <circle cx="31.6" cy="15.2" r="3.5" fill={fur} />
          <circle cx="16.5" cy="15.4" r="1.8" fill={pur} />
          <circle cx="31.5" cy="15.4" r="1.8" fill={pur} />
          <ellipse cx="24" cy="26" rx="10.4" ry="12.8" fill={fur} />
          <path
            d="M14 22.4 q4.8 -3.4 10 0.4 q5.2 -3.8 10 -0.4 q-0.4 5 -4.8 5.2 q-3.2 0 -5.2 -1.8 q-2 1.8 -5.2 1.8 q-4.4 -0.2 -4.8 -5.2 Z"
            fill={pur}
          />
          <Sheen u={u} cx={19.6} cy={17.6} rx={4.4} ry={2} />
          <Eye u={u} cx={19.6} cy={24.2} r={2} />
          <Eye u={u} cx={28.4} cy={24.2} r={2} />
          <ellipse cx="24" cy="32" rx="4.8" ry="3.6" fill="#FFFFFF" />
          <ellipse cx="24" cy="30.9" rx="1.9" ry="1.35" fill={`url(#${u}ink)`} />
          <ellipse cx="23.4" cy="30.5" rx="0.6" ry="0.35" fill="#FFFFFF" opacity="0.85" />
          <path d="M24 32.2 v1 M24 33.2 q-1.2 0.9 -2.2 0.2 M24 33.2 q1.2 0.9 2.2 0.2" {...line} strokeWidth="0.85" />
        </g>
      );
    case 'parakeet':
      return (
        <g filter={`url(#${u}lift)`}>
          {/* crest */}
          <path d="M21.4 15.6 C20.4 11.6 22 8.8 25.2 8.4 C23.8 10.8 24 13.2 25 15.2 Z" fill={pur} />
          <path d="M24.6 15.2 C25.6 11.8 28 10.4 30.6 11.2 C28.8 12.4 27.8 14 27.6 16 Z" fill={pur} />
          {/* purple budgie head */}
          <circle cx="23.6" cy="26.4" r="12" fill={pur} />
          {/* white face */}
          <path d="M18.6 21.6 C21.6 18.6 28.6 18.4 31.6 22.4 C33.6 25.6 33 31.4 29.6 34.6 C26.4 37.2 21.4 36.8 19.4 33.6 C17.4 30.2 16.8 24.6 18.6 21.6 Z" fill={fur} />
          <Sheen u={u} cx={16.8} cy={19.6} rx={3.8} ry={1.6} />
          {/* wing feathers */}
          <path d="M12.6 28.4 C12.6 33.8 16 37.4 20.4 38.2" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.1" strokeLinecap="round" fill="none" />
          <path d="M14.6 27.6 C15 32 17.4 34.8 20.6 35.8" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1" strokeLinecap="round" fill="none" />
          <ellipse cx="22.4" cy="30.6" rx="2.6" ry="1.8" fill={blush} />
          <Eye u={u} cx={25.4} cy={24.6} r={2.2} />
          {/* cere + hooked beak */}
          <ellipse cx="30.4" cy="25.2" rx="1.6" ry="1" fill={pur} />
          <path d="M29.4 26.2 C33.2 25.8 34.8 28.4 33.6 31.4 C32.4 30.2 31 29.8 29.6 29.6 C28.8 28.4 28.8 27.2 29.4 26.2 Z" fill="#FFFFFF" stroke="#16193B" strokeWidth="0.7" strokeLinejoin="round" />
          <path d="M30.4 27 C31.8 26.9 32.8 27.6 33.1 28.6" stroke="#6C63FF" strokeWidth="0.6" strokeLinecap="round" fill="none" opacity="0.6" />
          <circle cx="27.2" cy="32.2" r="1" fill={`url(#${u}ink)`} />
        </g>
      );
  }
}

export function PetAvatar({ pet, size = 40, ring = false }: { pet: PetId; size?: number; ring?: boolean }) {
  const u = `p${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden focusable="false" className="shrink-0">
      <Defs u={u} />
      <circle cx="24" cy="24" r="23" fill={`url(#${u}bg)`} />
      <circle cx="24" cy="24" r="22.4" fill="none" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1" />
      {ring && <circle cx="24" cy="24" r="23" fill="none" stroke="#6C63FF" strokeWidth="1.6" />}
      {/* contact shadow */}
      <ellipse cx="24" cy="40.6" rx="11" ry="2" fill="#16193B" opacity="0.16" filter={`url(#${u}soft)`} />
      <Face id={pet} u={u} />
    </svg>
  );
}
