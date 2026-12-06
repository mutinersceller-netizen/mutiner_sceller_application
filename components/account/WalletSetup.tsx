'use client';
import { ArrowRight, CheckCircle2, KeyRound, Link2, ShieldCheck, Sparkles, Vault, Wallet as WalletIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BackButton } from '../ui/BackButton';
import { useI18n } from '@/lib/client/i18n';
import { connectMetaMask, newWalletId, simulatedAddress, type Wallet } from '@/lib/client/account';
import { Button, Hash, Notice, SimTag } from '../ui/primitives';

/** Demo address used when MetaMask is not installed (matches the spec's 0x71C…89A4). */
const DEMO_CONNECTED = '0x71C7a3E1b6f4D2c9085E3aB7f61d40C2e5b989A4';

type Stage = 'choose' | 'connecting' | 'create1' | 'create2' | 'create3' | 'done';

/**
 * Connect an existing MetaMask, or create a wallet with a 3-micro-step guide,
 * without leaving the screen. Wallet creation is simulated in this build (no keys).
 */
export function WalletSetup({
  defaultAlias,
  onDone,
  onCancel,
  registerBack,
}: {
  defaultAlias: string;
  onDone: (w: Omit<Wallet, 'primary'>) => void;
  onCancel?: () => void;
  /**
   * When the host screen owns the top-left "Back" button, it registers here: the handler
   * steps back inside the wizard and returns true, or returns false when already at the start.
   */
  registerBack?: (fn: (() => boolean) | null) => void;
}) {
  const { t } = useI18n();
  const [stage, setStage] = useState<Stage>('choose');
  const [alias, setAlias] = useState(defaultAlias);
  const [result, setResult] = useState<Omit<Wallet, 'primary'> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const connect = async () => {
    setErr(null);
    setStage('connecting');
    try {
      const addr = await connectMetaMask();
      setResult({ id: newWalletId(), alias, address: addr ?? DEMO_CONNECTED, origin: addr ? 'metamask' : 'demo' });
      setStage('done');
    } catch {
      setErr(t('ws.connectError'));
      setStage('choose');
    }
  };

  const create = () => {
    setStage('create3');
    setTimeout(() => {
      setResult({ id: newWalletId(), alias: alias.trim() || defaultAlias, address: simulatedAddress(), origin: 'created' });
      setStage('done');
    }, 1200);
  };

  const step = stage === 'create1' ? 1 : stage === 'create2' ? 2 : stage === 'create3' ? 3 : 0;
  const backOne = (): boolean => {
    if (stage === 'create2') return setStage('create1'), true;
    if (stage === 'create1' || stage === 'done') return setStage('choose'), setResult(null), true;
    return false;
  };
  const backRef = useRef(backOne);
  backRef.current = backOne;
  useEffect(() => {
    if (!registerBack) return;
    registerBack(() => backRef.current());
    return () => registerBack(null);
  }, [registerBack]);
  const ownBack = !registerBack;

  if (stage === 'done' && result) {
    return (
      <div className="flex flex-col gap-4">
        {ownBack && <BackButton onClick={backOne} />}
        <div role="status" className="flex flex-col gap-2 rounded-card border border-success-line bg-success-bg p-5">
          <p className="flex items-center gap-2 text-lg font-bold">
            <CheckCircle2 className="h-6 w-6 text-success-fg" aria-hidden />
            {result.origin === 'created' ? t('ws.createdTitle') : t('ws.connectedTitle')}
          </p>
          <p className="font-semibold">{result.alias}</p>
          <Hash value={result.address} />
          {result.origin !== 'metamask' && (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <SimTag />
              {result.origin === 'created' ? t('ws.simCreated') : t('ws.simConnected')}
            </p>
          )}
        </div>
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => onDone(result)} icon={<ArrowRight className="h-5 w-5" aria-hidden />}>
            {t('ws.finish')}
          </Button>
        </div>
      </div>
    );
  }

  if (step > 0) {
    return (
      <div className="flex flex-col gap-5">
        {ownBack && stage !== 'create3' && <BackButton onClick={backOne} />}
        <div className="flex items-center gap-3" aria-label={t('progress.step', { n: String(step), total: '3' })}>
          {[1, 2, 3].map((n) => (
            <span key={n} aria-hidden className={`h-1.5 flex-1 rounded-full ${n <= step ? 'bg-brand-600' : 'bg-line'}`} />
          ))}
          <span className="shrink-0 text-sm font-semibold">{t('progress.step', { n: String(step), total: '3' })}</span>
        </div>
        {stage === 'create1' && (
          <>
            <div className="flex items-start gap-4 rounded-card bg-lavender p-5">
              <Vault className="h-8 w-8 shrink-0 text-brand-600" aria-hidden />
              <div>
                <p className="text-lg font-bold">{t('ws.c1Title')}</p>
                <p className="mt-1">{t('ws.c1Body')}</p>
              </div>
            </div>
            <ul className="flex flex-col gap-2 text-[15px]">
              {(['ws.c1b1', 'ws.c1b2', 'ws.c1b3'] as const).map((k) => (
                <li key={k} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  {t(k)}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="primary" onClick={() => setStage('create2')} icon={<ArrowRight className="h-5 w-5" aria-hidden />}>
                {t('onb.continue')}
              </Button>
            </div>
          </>
        )}
        {stage === 'create2' && (
          <>
            <label className="flex flex-col gap-2">
              <span className="font-semibold">{t('ws.aliasLabel')}</span>
              <span className="text-sm text-ink/75">{t('ws.aliasHelp')}</span>
              <input
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                className="min-h-12 rounded-ctl border border-line bg-white px-4 text-base"
                maxLength={40}
              />
            </label>
            <div className="flex items-start gap-3 rounded-card border border-line p-4 text-[15px]">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden />
              <div>
                <p className="font-semibold">{t('ws.c2Title')}</p>
                <p className="mt-1">{t('ws.c2Body')}</p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="primary" onClick={create} icon={<Sparkles className="h-5 w-5" aria-hidden />}>
                {t('ws.createNow')}
              </Button>
            </div>
          </>
        )}
        {stage === 'create3' && <Notice data={{ kind: 'progress', title: t('ws.creating') }} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {err && <Notice data={{ kind: 'danger', title: err }} />}
      {stage === 'connecting' && <Notice data={{ kind: 'progress', title: t('ws.connecting') }} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-card border border-line bg-white p-5">
          <span className="grid h-11 w-11 place-items-center rounded-ctl bg-lavender">
            <Link2 className="h-5 w-5 text-brand-600" aria-hidden />
          </span>
          <p className="font-bold">{t('ws.optA')}</p>
          <p className="text-[15px] text-ink/75">{t('ws.optABody')}</p>
          <Button variant="primary" className="mt-auto" onClick={connect} loading={stage === 'connecting'} icon={<WalletIcon className="h-5 w-5" aria-hidden />}>
            {t('ws.connect')}
          </Button>
        </div>
        <div className="flex flex-col gap-3 rounded-card border border-line bg-white p-5">
          <span className="grid h-11 w-11 place-items-center rounded-ctl bg-lavender">
            <KeyRound className="h-5 w-5 text-brand-600" aria-hidden />
          </span>
          <p className="font-bold">{t('ws.optB')}</p>
          <p className="text-[15px] text-ink/75">{t('ws.optBBody')}</p>
          <Button className="mt-auto" onClick={() => setStage('create1')} icon={<Sparkles className="h-5 w-5 text-brand-600" aria-hidden />}>
            {t('ws.create')}
          </Button>
        </div>
      </div>
      {onCancel && (
        <div>
          <Button variant="ghost" onClick={onCancel}>
            {t('confirm.cancel')}
          </Button>
        </div>
      )}
    </div>
  );
}
