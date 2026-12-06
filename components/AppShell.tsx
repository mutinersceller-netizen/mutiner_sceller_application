'use client';
import { LogOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { I18nProvider, useI18n } from '@/lib/client/i18n';
import { AccountProvider, useAccount } from './account/AccountProvider';
import { ProfileCenter, type ProfileTab } from './account/ProfileCenter';
import { Welcome } from './account/Welcome';
import { Assistant } from './assistant/AssistantPanel';
import { AssistantProvider } from './assistant/AssistantProvider';
import { CollectGate } from './collections/CollectGate';
import { Onboarding } from './Onboarding';
import { ReceiptProvider } from './receipt/Receipt';
import { TopBar, type AppContext } from './TopBar';
import { TreasuryView } from './treasury/TreasuryView';
import { BackButton } from './ui/BackButton';
import { Modal } from './ui/Modal';
import { Button } from './ui/primitives';
import { ToastProvider } from './ui/Toast';
import { TourProvider } from './tour/Tour';

interface View {
  context: AppContext;
  tab: ProfileTab | null;
}
const same = (a: View, b: View) => a.context === b.context && a.tab === b.tab;

/**
 * In-app navigation history: every view change is pushed, and "← Back" / Alt+← returns to
 * exactly the previous view. Balances and paid invoices live in the backend and the language
 * in its own provider, so going back never resets them.
 */
function useHistory(initial: View) {
  const [view, setView] = useState<View>(initial);
  const [stack, setStack] = useState<View[]>([]);
  const viewRef = useRef(view);
  viewRef.current = view;
  const stackRef = useRef(stack);
  stackRef.current = stack;

  const go = useCallback((next: View) => {
    if (same(next, viewRef.current)) return;
    setStack((s) => [...s.slice(-19), viewRef.current]);
    setView(next);
    window.scrollTo({ top: 0 });
  }, []);
  /** Changes view without adding a history entry (used by the guided tour). */
  const replace = useCallback((next: View) => {
    if (same(next, viewRef.current)) return;
    setView(next);
  }, []);
  const back = useCallback(() => {
    const s = stackRef.current;
    if (!s.length) return;
    setView(s[s.length - 1]!);
    setStack(s.slice(0, -1));
    window.scrollTo({ top: 0 });
  }, []);
  return { view, canGoBack: stack.length > 0, go, back, replace };
}

function SignOutDialog({ open, onClose, onConfirm }: { open: boolean; onClose: () => void; onConfirm: () => void }) {
  const { t } = useI18n();
  return (
    <Modal open={open} onClose={onClose} title={t('so.title')}>
      <div className="flex flex-col gap-5">
        <p className="text-[15px]">{t('so.body')}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>
            {t('confirm.cancel')}
          </Button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex min-h-11 items-center gap-2 rounded-ctl bg-danger-fg px-5 text-[15px] font-semibold text-white hover:bg-[#B91C1C] focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            {t('so.confirm')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function App({ fresh }: { fresh: boolean }) {
  const { t } = useI18n();
  const { account, signOut } = useAccount();
  const { view, canGoBack, go, back, replace } = useHistory({ context: 'treasury', tab: null });
  const tourNavigate = useCallback((c: AppContext) => replace({ context: c, tab: null }), [replace]);
  const [askSignOut, setAskSignOut] = useState(false);

  // Alt + ← goes back (unless a modal or drawer is open: those close with Esc).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.key !== 'ArrowLeft') return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [back]);

  if (!account) return null;
  const openProfile = (tab: ProfileTab = 'data') => go({ context: view.context, tab });

  return (
    <AssistantProvider role={view.context} notify={account.settings.notify}>
      <TourProvider navigate={tourNavigate} firstRun={fresh}>
      <TopBar
        context={view.context}
        onContext={(c) => go({ context: c, tab: null })}
        name={account.name}
        email={account.email}
        onProfile={() => openProfile()}
        onSignOut={() => setAskSignOut(true)}
        profileActive={Boolean(view.tab)}
      />
      <main id="main" className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 pb-32 pt-4 sm:px-6 sm:pt-6">
        {canGoBack && <BackButton onClick={back} />}
        {view.tab ? (
          <ProfileCenter tab={view.tab} onTab={(tab) => go({ context: view.context, tab })} onSignOut={() => setAskSignOut(true)} />
        ) : view.context === 'treasury' ? (
          <TreasuryView company={account.company ?? account.name} onOpenMemory={() => openProfile('memory')} />
        ) : (
          <CollectGate onAddBank={() => openProfile('accounts')} />
        )}
      </main>
      <Assistant onOpenSettings={() => openProfile('assistant')} />
      <SignOutDialog
        open={askSignOut}
        onClose={() => setAskSignOut(false)}
        onConfirm={() => {
          setAskSignOut(false);
          signOut();
        }}
      />
      </TourProvider>
    </AssistantProvider>
  );
}

function Inner() {
  const { account, ready, signedIn, signIn, create } = useAccount();
  const [newAccount, setNewAccount] = useState(false);
  const [fresh, setFresh] = useState(false);

  if (!ready) return null;
  if (!account || newAccount)
    return (
      <Onboarding
        onCreate={(a) => {
          setNewAccount(false);
          setFresh(true);
          create(a);
        }}
        onExit={account ? () => setNewAccount(false) : undefined}
      />
    );
  if (!signedIn) return <Welcome account={account} onSignIn={signIn} onNewAccount={() => setNewAccount(true)} />;
  return <App fresh={fresh} />;
}

export function AppShell() {
  return (
    <I18nProvider>
      <ToastProvider>
        <AccountProvider>
          <ReceiptProvider>
            <Inner />
          </ReceiptProvider>
        </AccountProvider>
      </ToastProvider>
    </I18nProvider>
  );
}
