'use client';
import { AlertCircle, ArrowRight, Building2, Fingerprint, HandCoins, Loader2, PencilLine } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useI18n } from '@/lib/client/i18n';
import { PASSKEY_PREFILL, defaultBank, type Account, type Wallet } from '@/lib/client/account';
import { BackButton } from './ui/BackButton';
import { WalletSetup } from './account/WalletSetup';
import { Logo } from './Logo';
import { LangToggle } from './TopBar';
import { Button, SimTag, cardCls } from './ui/primitives';

const inputCls =
  'min-h-12 w-full rounded-ctl border bg-white px-4 text-base text-ink placeholder:text-ink/60 focus-visible:border-brand-500';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Progressive 2-step onboarding for one hybrid account (treasury + collections). */
export function Onboarding({ onCreate, onExit }: { onCreate: (a: Account) => void; onExit?: () => void }) {
  const { t } = useI18n();
  const [step, setStep] = useState<1 | 2>(1);
  const [mode, setMode] = useState<'start' | 'passkey-loading' | 'form'>('start');
  const [access, setAccess] = useState<'passkey' | 'manual'>('manual');
  const [form, setForm] = useState({ name: '', email: '', company: '' });
  const [touched, setTouched] = useState(false);
  const wizardBack = useRef<(() => boolean) | null>(null);
  const registerBack = useCallback((fn: (() => boolean) | null) => {
    wizardBack.current = fn;
  }, []);

  const nameErr = touched && !form.name.trim();
  const emailErr = touched && !EMAIL.test(form.email.trim());

  const passkey = () => {
    setMode('passkey-loading');
    setTimeout(() => {
      setForm({ ...PASSKEY_PREFILL });
      setAccess('passkey');
      setMode('form');
    }, 900);
  };

  const finish = (w: Omit<Wallet, 'primary'>) => {
    onCreate({
      name: form.name.trim(),
      email: form.email.trim(),
      company: form.company.trim() || undefined,
      access,
      wallets: [{ ...w, primary: true }],
      banks: [defaultBank(form.name.trim())],
      ensName: 'logistica.proveedores.mutiner.eth',
      settings: { notify: 'all' },
      createdAt: Date.now(),
    });
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Logo />
          <LangToggle />
        </div>
      </header>
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <div className="flex flex-col gap-3">
          {(step === 2 || mode === 'form' || onExit) && (
            <BackButton
              onClick={() => {
                if (step === 2) {
                  if (!wizardBack.current?.()) setStep(1); // step back inside the wallet guide first
                }
                else if (mode === 'form') setMode('start');
                else onExit?.();
              }}
            />
          )}
          <div className="flex items-center gap-3" aria-hidden>
            {[1, 2].map((n) => (
              <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? 'bg-brand-600' : 'bg-line'}`} />
            ))}
          </div>
          <p className="text-sm font-semibold text-brand-600">{t('progress.step', { n: String(step), total: '2' })}</p>
          <h1 className="text-3xl font-extrabold leading-tight tracking-[-0.02em] sm:text-4xl">
            {step === 1 ? t('ob.s1Title') : t('ob.s2Title')}
          </h1>
          <p className="text-lg text-ink/75">{step === 1 ? t('ob.s1Lead') : t('ob.s2Lead')}</p>
        </div>

        {step === 1 && (
          <div className="flex flex-wrap gap-2 text-sm font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-lavender px-3 py-1.5">
              <Building2 className="h-4 w-4 text-brand-600" aria-hidden />
              {t('nav.role.treasury')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-lavender px-3 py-1.5">
              <HandCoins className="h-4 w-4 text-brand-600" aria-hidden />
              {t('nav.role.collect')}
            </span>
          </div>
        )}

        {step === 1 && mode !== 'form' && (
          <div className={`${cardCls} flex flex-col gap-4 p-6 sm:p-8`}>
            <Button variant="primary" className="min-h-14 w-full text-base" onClick={passkey} loading={mode === 'passkey-loading'} icon={<Fingerprint className="h-6 w-6" aria-hidden />}>
              {t('ob.passkey')}
            </Button>
            <p className="text-center text-sm text-ink/75">{t('ob.passkeyNote')}</p>
            <div className="flex items-center gap-3 text-sm text-ink/70" aria-hidden>
              <span className="h-px flex-1 bg-line" />
              {t('ob.or')}
              <span className="h-px flex-1 bg-line" />
            </div>
            <Button
              variant="ghost"
              onClick={() => {
                setAccess('manual');
                setMode('form');
              }}
              icon={<PencilLine className="h-4 w-4" aria-hidden />}
            >
              {t('ob.manual')}
            </Button>
            {mode === 'passkey-loading' && (
              <p role="status" className="flex items-center justify-center gap-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin text-progress-fg" aria-hidden />
                {t('ob.passkeyLoading')}
              </p>
            )}
          </div>
        )}

        {step === 1 && mode === 'form' && (
          <form
            noValidate
            className={`${cardCls} flex flex-col gap-5 p-6 sm:p-8`}
            onSubmit={(e) => {
              e.preventDefault();
              setTouched(true);
              if (form.name.trim() && EMAIL.test(form.email.trim())) setStep(2);
            }}
          >
            {access === 'passkey' && (
              <p role="status" className="flex flex-wrap items-center gap-2 rounded-ctl border border-success-line bg-success-bg p-3 text-sm font-semibold">
                <Fingerprint className="h-4 w-4 text-success-fg" aria-hidden />
                {t('ob.prefilled')}
                <SimTag />
              </p>
            )}
            {(
              [
                ['name', t('pf.name'), 'name', nameErr ? t('ob.errName') : null],
                ['email', t('pf.email'), 'email', emailErr ? t('ob.errEmail') : null],
                ['company', `${t('pf.company')} (${t('ob.optional')})`, 'organization', null],
              ] as const
            ).map(([key, label, ac, error]) => (
              <label key={key} className="flex flex-col gap-2">
                <span className="font-semibold">{label}</span>
                <input
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  autoComplete={ac}
                  type={key === 'email' ? 'email' : 'text'}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${key}-err` : undefined}
                  className={`${inputCls} ${error ? 'border-danger-fg' : 'border-line'}`}
                />
                {error && (
                  <span id={`${key}-err`} className="flex items-center gap-1.5 text-sm font-semibold">
                    <AlertCircle className="h-4 w-4 text-danger-fg" aria-hidden />
                    {error}
                  </span>
                )}
              </label>
            ))}
            <div className="flex flex-wrap justify-end gap-3">
              <Button type="submit" variant="primary" icon={<ArrowRight className="h-5 w-5" aria-hidden />}>
                {t('ob.confirm')}
              </Button>
            </div>
          </form>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-4">
            <WalletSetup defaultAlias={t('ws.defaultAlias')} onDone={finish} registerBack={registerBack} />
          </div>
        )}
      </main>
    </div>
  );
}
