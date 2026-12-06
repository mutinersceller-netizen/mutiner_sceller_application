/**
 * Mútiner Sceller imagotype: two interlocking rings in dynamic balance — the bridge between
 * traditional banking (deep indigo) and intelligent orchestration (electric purple).
 * The purple ring passes over the indigo one at the top and under it at the bottom.
 * The weave uses a white underlay, so the mark is meant for light surfaces.
 */
export function LogoMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden className={className}>
      {/* indigo ring: traditional banking */}
      <circle cx="14.5" cy="21.0" r="9.0" stroke="#16193B" strokeWidth="4" />
      {/* purple ring: intelligent orchestration / liquidity in motion, lifted for dynamic balance */}
      <circle cx="25.5" cy="19.0" r="9.0" stroke="#6C63FF" strokeWidth="4" />
      {/* weave: indigo passes over purple at the lower crossing, so the rings interlock */}
      <path d="M22.99 23.97 A9.0 9.0 0 0 1 18.54 29.04" stroke="#FFFFFF" strokeWidth="7" />
      <path d="M22.99 23.97 A9.0 9.0 0 0 1 18.54 29.04" stroke="#16193B" strokeWidth="4" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span
        className={`font-sans font-extrabold tracking-[-0.02em] text-ink ${compact ? 'sr-only sm:not-sr-only sm:text-lg' : 'text-lg'}`}
      >
        Mútiner Sceller
      </span>
    </span>
  );
}
