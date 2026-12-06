'use client';
import { Building2, ChevronDown, HandCoins, HelpCircle, LogOut, ScrollText, UserRound } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useI18n } from '@/lib/client/i18n';
import { initials } from '@/lib/client/account';
import { AuditPanel } from './AuditPanel';
import { TourButton, useTour } from './tour/Tour';
import { Logo } from './Logo';

export type AppContext = 'treasury' | 'collect';

export function LangToggle() {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="group" aria-label={t('lang.label')} className="inline-flex items-center rounded-ctl border border-line bg-white p-0.5">
      {(['es', 'en'] as const).map((l, i) => (
        <span key={l} className="flex items-center">
          {i === 1 && <span aria-hidden className="mx-0.5 h-5 w-px bg-line" />}
          <button
            type="button"
            onClick={() => setLang(l)}
            aria-pressed={lang === l}
            className={`min-h-10 min-w-11 rounded-[10px] px-2 text-sm font-bold uppercase transition-colors ${
              lang === l ? 'bg-ink text-white' : 'text-ink hover:bg-lavender'
            }`}
          >
            {l}
          </button>
        </span>
      ))}
    </div>
  );
}

/**
 * User menu (Fitts + error prevention): sign-out lives at the end of a menu, in crimson,
 * away from the frequent controls, and always asks for confirmation.
 */
function UserMenu({ name, email, active, onProfile, onSignOut }: { name: string; email: string; active: boolean; onProfile: () => void; onSignOut: () => void }) {
  const { t } = useI18n();
  const tour = useTour();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    items.current[0]?.focus();
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const close = (focusBtn = true) => {
    setOpen(false);
    if (focusBtn) btn.current?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items.current.filter(Boolean) as HTMLButtonElement[];
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = (i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length;
      list[n]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrap} className="relative" data-tour="profile">
      <button
        ref={btn}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${t('nav.userMenu')}: ${name}`}
        className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 p-0.5 pr-1.5 transition-colors ${
          active || open ? 'border-brand-500' : 'border-transparent hover:border-brand-500'
        }`}
      >
        <span className={`grid h-9 w-9 place-items-center rounded-full text-sm font-bold ${active ? 'bg-ink text-white' : 'bg-lavender text-ink'}`}>
          {initials(name)}
        </span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t('nav.userMenu')}
          onKeyDown={onKey}
          className="absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-white p-2 text-ink shadow-xl"
        >
          <div className="px-3 py-2" role="none">
            <p className="truncate font-bold">{name}</p>
            <p className="truncate text-sm text-ink/75">{email}</p>
          </div>
          <button
            ref={(el) => {
              items.current[0] = el;
            }}
            type="button"
            role="menuitem"
            onClick={() => {
              close(false);
              onProfile();
            }}
            className="flex min-h-11 w-full items-center gap-2 rounded-ctl px-3 text-left font-semibold hover:bg-lavender focus-visible:bg-lavender"
          >
            <UserRound className="h-4 w-4 text-brand-600" aria-hidden />
            {t('nav.profileAccounts')}
          </button>
          <button
            ref={(el) => {
              items.current[1] = el;
            }}
            type="button"
            role="menuitem"
            onClick={() => {
              close(false);
              tour.start();
            }}
            className="flex min-h-11 w-full items-center gap-2 rounded-ctl px-3 text-left font-semibold hover:bg-lavender focus-visible:bg-lavender"
          >
            <HelpCircle className="h-4 w-4 text-brand-600" aria-hidden />
            {t('tour.quickGuide')}
          </button>
          <div role="separator" className="my-2 border-t border-line" />
          <button
            ref={(el) => {
              items.current[2] = el;
            }}
            type="button"
            role="menuitem"
            onClick={() => {
              close(false);
              onSignOut();
            }}
            className="flex min-h-11 w-full items-center gap-2 rounded-ctl px-3 text-left font-semibold text-danger-fg hover:bg-danger-bg focus-visible:bg-danger-bg"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            {t('so.signOut')}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Logo · context switch (one hybrid account: Treasury | Collections) · audit log · language · profile.
 */
export function TopBar({
  context,
  onContext,
  name,
  email,
  onProfile,
  onSignOut,
  profileActive,
}: {
  context: AppContext;
  onContext: (c: AppContext) => void;
  name: string;
  email: string;
  onProfile: () => void;
  onSignOut: () => void;
  profileActive: boolean;
}) {
  const { t } = useI18n();
  const [auditOpen, setAuditOpen] = useState(false);
  const closeAudit = useCallback(() => setAuditOpen(false), []);
  const opts: { id: AppContext; label: string; Icon: typeof Building2 }[] = [
    { id: 'treasury', label: t('nav.role.treasury'), Icon: Building2 },
    { id: 'collect', label: t('nav.role.collect'), Icon: HandCoins },
  ];

  return (
    <>
      <header className="relative z-40 border-b border-line bg-white sm:sticky sm:top-0">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded-ctl focus:bg-white focus:px-3 focus:py-2"
        >
          {t('nav.skip')}
        </a>
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:gap-5 sm:px-6">
          <Logo compact />

          <div role="group" aria-label={t('nav.context')} data-tour="context-switch" className="flex items-center rounded-ctl bg-lavender p-1">
            {opts.map(({ id, label, Icon }) => {
              const on = !profileActive && context === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onContext(id)}
                  aria-pressed={on}
                  className={`inline-flex min-h-10 min-w-11 items-center justify-center gap-1.5 rounded-[10px] px-2.5 text-sm font-semibold transition-colors sm:px-3 ${
                    on ? 'bg-white text-ink shadow-sm' : 'text-ink/80 hover:text-ink'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${on ? 'text-brand-600' : ''}`} aria-hidden />
                  <span className="sr-only md:not-sr-only">{label}</span>
                </button>
              );
            })}
          </div>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <TourButton />
            <button
              type="button"
              onClick={() => setAuditOpen(true)}
              aria-haspopup="dialog"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-ctl px-2 text-sm font-semibold text-ink hover:bg-lavender lg:px-3"
            >
              <ScrollText className="h-5 w-5 text-brand-600" aria-hidden />
              <span className="sr-only lg:not-sr-only">{t('nav.audit')}</span>
            </button>
            <div className="hidden sm:block">
              <LangToggle />
            </div>
            <UserMenu name={name} email={email} active={profileActive} onProfile={onProfile} onSignOut={onSignOut} />
          </div>
        </div>
      </header>
      {/* Rendered outside the sticky header so the fixed drawer covers the whole viewport. */}
      <AuditPanel open={auditOpen} onClose={closeAudit} />
    </>
  );
}
