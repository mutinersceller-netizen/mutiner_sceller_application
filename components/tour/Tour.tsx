'use client';
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useI18n, type MsgKey } from '@/lib/client/i18n';
import { useAssistant } from '../assistant/AssistantProvider';
import { PetAvatar } from '../assistant/pets';
import type { AppContext } from '../TopBar';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/primitives';

/**
 * Guided walkthrough led by the user's AI pet. 6 steps across both contexts of the hybrid
 * account. Read-only: it never moves money or clicks anything for the user.
 */
interface Step {
  target: string;
  /** Fallback target if the main one is not on screen (e.g. collections still resolving ENS). */
  fallback?: string;
  context: AppContext;
  key: 'context' | 'overview' | 'invoices' | 'collect' | 'assistant' | 'profile';
}

const STEPS: Step[] = [
  { key: 'context', target: 'context-switch', context: 'treasury' },
  { key: 'overview', target: 'overview', context: 'treasury' },
  { key: 'invoices', target: 'invoices', context: 'treasury' },
  { key: 'collect', target: 'collect-balance', fallback: 'collect-gate', context: 'collect' },
  { key: 'assistant', target: 'assistant-fab', context: 'collect' },
  { key: 'profile', target: 'profile', context: 'treasury' },
];

const SEEN = 'ms.tour.seen';

interface Ctx {
  start: () => void;
  active: boolean;
}
const TourCtx = createContext<Ctx>({ start: () => {}, active: false });
export const useTour = () => useContext(TourCtx);

type Rect = { top: number; left: number; width: number; height: number };
const PAD = 8;

function findTarget(s: Step): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>(`[data-tour="${s.target}"]`) ??
    (s.fallback ? document.querySelector<HTMLElement>(`[data-tour="${s.fallback}"]`) : null)
  );
}

export function TourProvider({
  children,
  navigate,
  firstRun,
}: {
  children: ReactNode;
  /** Switches view without adding to the back history. */
  navigate: (c: AppContext) => void;
  /** True right after sign-up: offer the tour once. */
  firstRun: boolean;
}) {
  const { t } = useI18n();
  const { pet, setOpen: setChatOpen } = useAssistant();
  const [intro, setIntro] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [vw, setVw] = useState(1024);
  const [cardH, setCardH] = useState(280);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (!firstRun) return;
    try {
      if (localStorage.getItem(SEEN)) return;
    } catch {
      /* ignore */
    }
    const id = setTimeout(() => setIntro(true), 600);
    return () => clearTimeout(id);
  }, [firstRun]);

  const markSeen = () => {
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      /* ignore */
    }
  };

  const start = useCallback(() => {
    markSeen();
    setIntro(false);
    setChatOpen(false);
    returnFocus.current = document.activeElement as HTMLElement | null;
    setStep(0);
  }, [setChatOpen]);

  const end = useCallback(
    (finished: boolean) => {
      markSeen();
      setStep(null);
      setRect(null);
      if (finished) navigate('treasury');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => returnFocus.current?.focus?.(), 50);
    },
    [navigate],
  );

  // Navigate to the step's context, then scroll its module into view.
  useEffect(() => {
    if (step == null) return;
    const s = STEPS[step]!;
    navigate(s.context);
    let tries = 0;
    let raf = 0;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const wait = () => {
      const el = findTarget(s);
      if (el) {
        if (el.closest('header')) window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); // header isn't sticky on phones
        else if (getComputedStyle(el).position !== 'fixed') el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      } else if (tries++ < 240) raf = requestAnimationFrame(wait); // up to ~4 s while the view loads
    };
    raf = requestAnimationFrame(wait);
    return () => cancelAnimationFrame(raf);
  }, [step, navigate]);

  // Track the highlighted module's position every frame (scroll, resize, late layout).
  useEffect(() => {
    if (step == null) return;
    let raf = 0;
    let last = '';
    const loop = () => {
      const el = findTarget(STEPS[step]!);
      setVw(window.innerWidth);
      const h = cardRef.current?.offsetHeight;
      if (h && Math.abs(h - cardH) > 2) setCardH(h);
      if (el) {
        const r = el.getBoundingClientRect();
        const next = { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
        const key = `${Math.round(next.top)}|${Math.round(next.left)}|${Math.round(next.width)}|${Math.round(next.height)}`;
        if (key !== last) {
          last = key;
          setRect(next);
        }
      } else if (last !== 'none') {
        last = 'none';
        setRect(null);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // Focus the primary control on each step; soft focus trap + Esc to skip.
  useEffect(() => {
    if (step == null) return;
    nextRef.current?.focus();
  }, [step]);
  useEffect(() => {
    if (step == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        end(false);
      } else if (e.key === 'Tab') {
        const f = Array.from(cardRef.current?.querySelectorAll<HTMLElement>('button') ?? []);
        if (!f.length) return;
        const first = f[0]!;
        const lastEl = f[f.length - 1]!;
        if (!cardRef.current?.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [step, end]);

  // Card placement: next to the module when there is room, bottom sheet on small screens.
  const CARD_W = 360;
  const CARD_H = cardH;
  let cardStyle: CSSProperties = {};
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  if (vw < 640 || !rect) {
    // Phones: a sheet on the opposite half of the screen from the spotlighted module.
    const lower = rect ? rect.top + rect.height / 2 > vh / 2 : false;
    cardStyle = rect
      ? lower
        ? { left: 12, right: 12, top: 12 }
        : { left: 12, right: 12, bottom: 12 }
      : { left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: Math.min(CARD_W, vw - 24) };
  } else {
    const left = Math.min(Math.max(12, rect.left + rect.width - CARD_W), vw - CARD_W - 12);
    const clampTop = (y: number) => Math.max(12, Math.min(y, vh - CARD_H - 12));
    if (rect.top + rect.height + CARD_H + 24 < vh) cardStyle = { top: clampTop(rect.top + rect.height + 12), left, width: CARD_W };
    else if (rect.top - CARD_H - 24 > 0) cardStyle = { top: clampTop(rect.top - CARD_H - 12), left, width: CARD_W };
    else cardStyle = { bottom: 16, right: 16, width: CARD_W };
  }

  const s = step != null ? STEPS[step]! : null;
  const isLast = step === STEPS.length - 1;

  return (
    <TourCtx.Provider value={{ start, active: step != null }}>
      {children}

      <Modal
        open={intro}
        onClose={() => {
          markSeen();
          setIntro(false);
        }}
        title={t('tour.introTitle')}
      >
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-4 rounded-card bg-lavender p-4">
            <PetAvatar pet={pet} size={64} ring />
            <p className="text-[15px] leading-relaxed">{t('tour.introBody')}</p>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="ghost"
              onClick={() => {
                markSeen();
                setIntro(false);
              }}
            >
              {t('tour.skipForNow')}
            </Button>
            <Button variant="primary" onClick={start} icon={<Sparkles className="h-5 w-5" aria-hidden />}>
              {t('tour.start')}
            </Button>
          </div>
        </div>
      </Modal>

      {s && (
        <div className="fixed inset-0 z-[70]" aria-hidden={false}>
          {/* Dim everything except the spotlighted module; the overlay blocks clicks (read-only tour). */}
          {rect ? (
            <div
              aria-hidden
              className="pointer-events-none fixed rounded-[18px] transition-all duration-300 motion-reduce:transition-none"
              style={{
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height,
                // 4px electric-purple ring + dimmed backdrop (slate-950 at 40%) around the module.
                boxShadow: '0 0 0 4px #6C63FF, 0 0 0 10px rgba(108, 99, 255, 0.25), 0 0 0 9999px rgba(2, 6, 23, 0.4)',
              }}
            />
          ) : (
            <div aria-hidden className="fixed inset-0 bg-[rgba(2,6,23,0.4)]" />
          )}
          <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

          <div
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="fixed flex flex-col gap-3 rounded-card border border-line bg-white p-5 text-ink shadow-2xl"
            style={cardStyle}
          >
            <div className="flex items-center gap-3">
              <PetAvatar pet={pet} size={44} ring />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-brand-600">
                  {t('tour.progress', { n: String(step! + 1), total: String(STEPS.length) })}
                </p>
                <div className="mt-1 flex gap-1" aria-hidden>
                  {STEPS.map((_, i) => (
                    <span key={i} className={`h-1 flex-1 rounded-full ${i <= step! ? 'bg-brand-600' : 'bg-line'}`} />
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => end(false)}
                className="-mr-2 -mt-2 inline-flex h-11 w-11 items-center justify-center rounded-ctl hover:bg-lavender"
                aria-label={t('tour.skip')}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <h2 id={titleId} className="text-lg font-bold leading-snug">
              {t(`tour.${s.key}.title` as MsgKey)}
            </h2>
            <p className="text-[15px] leading-relaxed">{t(`tour.${s.key}.body` as MsgKey)}</p>
            <p className="sr-only" aria-live="polite">
              {t('tour.progress', { n: String(step! + 1), total: String(STEPS.length) })}: {t(`tour.${s.key}.title` as MsgKey)}
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <Button variant="ghost" onClick={() => end(false)}>
                {t('tour.skip')}
              </Button>
              <div className="flex gap-2">
                {step! > 0 && (
                  <Button onClick={() => setStep(step! - 1)} icon={<ArrowLeft className="h-4 w-4" aria-hidden />}>
                    {t('tour.back')}
                  </Button>
                )}
                <button
                  ref={nextRef}
                  type="button"
                  onClick={() => (isLast ? end(true) : setStep(step! + 1))}
                  className="inline-flex min-h-11 items-center gap-2 rounded-ctl bg-brand-600 px-5 text-[15px] font-semibold text-white hover:bg-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                >
                  {isLast ? t('tour.finish') : t('tour.next')}
                  {isLast ? <Check className="h-4 w-4" aria-hidden /> : <ArrowRight className="h-4 w-4" aria-hidden />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </TourCtx.Provider>
  );
}

/** Small "?" button that replays the tour (Help & documentation). */
export function TourButton() {
  const { t } = useI18n();
  const { start } = useTour();
  return (
    <button
      type="button"
      onClick={start}
      aria-label={t('tour.quickGuide')}
      title={t('tour.quickGuide')}
      className="grid h-11 w-11 place-items-center rounded-full text-lg font-extrabold text-brand-600 hover:bg-lavender"
    >
      ?
    </button>
  );
}

