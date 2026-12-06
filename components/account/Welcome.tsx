'use client';
import { Fingerprint, LogIn, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '@/lib/client/i18n';
import { initials, type Account } from '@/lib/client/account';
import { Logo } from '../Logo';
import { LangToggle } from '../TopBar';
import { Button, SimTag, cardCls } from '../ui/primitives';

/** Shown after signing out: the account and settings are still saved in this browser. */
export function Welcome({ account, onSignIn, onNewAccount }: { account: Account; onSignIn: () => void; onNewAccount: () => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Logo />
          <LangToggle />
        </div>
      </header>
      <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 pb-16 pt-10 sm:px-6 sm:pt-16">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">{t('wc.title')}</h1>
          <p className="text-lg text-ink/75">{t('wc.lead')}</p>
        </div>
        <div className={`${cardCls} flex flex-col gap-5 p-6 sm:p-8`}>
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-ink text-lg font-bold text-white">{initials(account.name)}</span>
            <div className="min-w-0">
              <p className="truncate text-lg font-bold">{account.name}</p>
              <p className="truncate text-ink/75">{account.email}</p>
            </div>
          </div>
          <Button
            variant="primary"
            className="min-h-14 w-full text-base"
            loading={busy}
            onClick={() => {
              setBusy(true);
              setTimeout(onSignIn, 700);
            }}
            icon={account.access === 'passkey' ? <Fingerprint className="h-6 w-6" aria-hidden /> : <LogIn className="h-5 w-5" aria-hidden />}
          >
            {account.access === 'passkey' ? t('ob.passkey') : t('wc.enter')}
          </Button>
          {account.access === 'passkey' && (
            <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-ink/75">
              {t('wc.passkeyNote')} <SimTag />
            </p>
          )}
        </div>
        <Button variant="ghost" className="self-start" onClick={onNewAccount} icon={<UserPlus className="h-4 w-4" aria-hidden />}>
          {t('wc.notYou')}
        </Button>
      </main>
    </div>
  );
}
