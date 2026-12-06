'use client';
import { AlertCircle, Landmark, Pencil, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '@/lib/client/i18n';
import {
  BANKS,
  abaCheck,
  bankInfo,
  clabeCheck,
  newBankId,
  type Account,
  type BankAccount,
  type BankId,
} from '@/lib/client/account';
import { useAssistant } from '../assistant/AssistantProvider';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { Button, Notice, SimTag, cardCls } from '../ui/primitives';
import { useAccount } from './AccountProvider';

/** "012180…4821" for CLABE, "ACH 0260…6789" style for routing:account. */
export function displayNumber(b: BankAccount) {
  if (b.number.includes(':')) {
    const [routing, acct] = b.number.split(':');
    return `ABA ${routing} · ****${acct!.slice(-4)}`;
  }
  return `${b.number.slice(0, 6)}…${b.number.slice(-4)}`;
}

const inputCls = 'min-h-12 w-full rounded-ctl border bg-white px-4 text-base text-ink';

function FieldError({ id, msg }: { id: string; msg: string }) {
  return (
    <span id={id} className="flex items-start gap-1.5 text-sm font-semibold">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger-fg" aria-hidden />
      {msg}
    </span>
  );
}

function BankForm({ holderDefault, first, onCancel, onSave }: { holderDefault: string; first: boolean; onCancel: () => void; onSave: (b: BankAccount) => void }) {
  const { t } = useI18n();
  const [bank, setBank] = useState<BankId>('BBVA');
  const [holder, setHolder] = useState(holderDefault);
  const [alias, setAlias] = useState('');
  const [clabe, setClabe] = useState('');
  const [routing, setRouting] = useState('');
  const [acct, setAcct] = useState('');
  const [currency, setCurrency] = useState<'MXN' | 'USD'>('MXN');
  const [primary, setPrimary] = useState(first);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const info = bankInfo(bank);
  const ach = info.rail === 'ACH';

  const validate = () => {
    const e: Record<string, string> = {};
    if (!holder.trim()) e.holder = t('bk.errHolder');
    if (ach) {
      if (!abaCheck(routing.trim())) e.routing = t('bk.errAba');
      if (!/^\d{6,17}$/.test(acct.trim())) e.acct = t('bk.errAcct');
    } else {
      const c = clabe.replace(/\s+/g, '');
      const r = clabeCheck(c);
      if (r === 'digits') e.clabe = t('bk.errDigits');
      else if (r === 'length') e.clabe = t('bk.errLength', { n: String(c.length) });
      else if (r === 'checksum') e.clabe = t('bk.errChecksum');
      else if (info.clabeCode && c.slice(0, 3) !== info.clabeCode) {
        const owner = BANKS.find((b) => b.clabeCode === c.slice(0, 3));
        e.clabe = t('bk.errBank', { code: c.slice(0, 3), owner: owner?.name ?? t('bk.otherBank'), bank: info.name });
      }
    }
    setErrs(e);
    return Object.keys(e).length === 0;
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!validate()) return;
        onSave({
          id: newBankId(),
          bank,
          holder: holder.trim(),
          alias: alias.trim() || info.name,
          number: ach ? `${routing.trim()}:${acct.trim()}` : clabe.replace(/\s+/g, ''),
          currency: ach ? 'USD' : currency,
          primary,
        });
      }}
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="bk-bank" className="font-semibold">
          {t('bk.bank')}
        </label>
        <select
          id="bk-bank"
          value={bank}
          onChange={(e) => {
            const v = e.target.value as BankId;
            setBank(v);
            setErrs({});
            if (bankInfo(v).rail === 'ACH') setCurrency('USD');
          }}
          className={`${inputCls} border-line`}
        >
          {BANKS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} · {b.rail}
            </option>
          ))}
        </select>
      </div>
      <label className="flex flex-col gap-2">
        <span className="font-semibold">{t('bk.holder')}</span>
        <input value={holder} onChange={(e) => setHolder(e.target.value)} aria-invalid={Boolean(errs.holder)} aria-describedby={errs.holder ? 'bk-holder-e' : undefined} className={`${inputCls} ${errs.holder ? 'border-danger-fg' : 'border-line'}`} autoComplete="name" />
        {errs.holder && <FieldError id="bk-holder-e" msg={errs.holder} />}
      </label>
      {ach ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-2">
            <span className="font-semibold">{t('bk.routing')}</span>
            <input value={routing} onChange={(e) => setRouting(e.target.value)} inputMode="numeric" aria-invalid={Boolean(errs.routing)} aria-describedby={errs.routing ? 'bk-r-e' : undefined} className={`${inputCls} font-mono ${errs.routing ? 'border-danger-fg' : 'border-line'}`} />
            {errs.routing && <FieldError id="bk-r-e" msg={errs.routing} />}
          </label>
          <label className="flex flex-col gap-2">
            <span className="font-semibold">{t('bk.acct')}</span>
            <input value={acct} onChange={(e) => setAcct(e.target.value)} inputMode="numeric" aria-invalid={Boolean(errs.acct)} aria-describedby={errs.acct ? 'bk-a-e' : undefined} className={`${inputCls} font-mono ${errs.acct ? 'border-danger-fg' : 'border-line'}`} />
            {errs.acct && <FieldError id="bk-a-e" msg={errs.acct} />}
          </label>
        </div>
      ) : (
        <label className="flex flex-col gap-2">
          <span className="font-semibold">{t('bk.clabe')}</span>
          <span className="text-sm text-ink/75">{t('bk.clabeHelp', { code: info.clabeCode ?? '' })}</span>
          <input
            value={clabe}
            onChange={(e) => setClabe(e.target.value)}
            inputMode="numeric"
            maxLength={22}
            aria-invalid={Boolean(errs.clabe)}
            aria-describedby={errs.clabe ? 'bk-c-e' : undefined}
            className={`${inputCls} font-mono ${errs.clabe ? 'border-danger-fg' : 'border-line'}`}
          />
          {errs.clabe && <FieldError id="bk-c-e" msg={errs.clabe} />}
        </label>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2">
          <span className="font-semibold">
            {t('bk.alias')} <span className="font-normal text-ink/75">· {t('ob.optional')}</span>
          </span>
          <input value={alias} onChange={(e) => setAlias(e.target.value)} placeholder={t('bk.aliasPh')} maxLength={40} className={`${inputCls} border-line placeholder:text-ink/60`} />
        </label>
        <div className="flex flex-col gap-2">
          <label htmlFor="bk-cur" className="font-semibold">
            {t('bk.currency')}
          </label>
          <select id="bk-cur" value={currency} onChange={(e) => setCurrency(e.target.value as 'MXN' | 'USD')} disabled={ach} className={`${inputCls} border-line disabled:bg-canvas`}>
            <option value="MXN">MXN</option>
            <option value="USD">USD</option>
          </select>
        </div>
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={primary} onChange={(e) => setPrimary(e.target.checked)} disabled={first} className="h-5 w-5 accent-[#5A52E8]" />
        <span className="font-semibold">{t('bk.makePrimaryCheck')}</span>
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('confirm.cancel')}
        </Button>
        <Button type="submit" variant="primary">
          {t('bk.save')}
        </Button>
      </div>
    </form>
  );
}

/** Block A — traditional bank accounts (fiat / SPEI / ACH), full CRUD. */
export function BanksBlock({ account }: { account: Account }) {
  const { t, num } = useI18n();
  const { update } = useAccount();
  const toast = useToast();
  const { snapshot } = useAssistant();
  const banks = account.banks ?? [];
  const pending = snapshot.supplier?.balance ?? 0;
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [blocked, setBlocked] = useState<string | null>(null);
  const [ask, setAsk] = useState<BankAccount | null>(null);

  const tryDelete = (b: BankAccount) => {
    setBlocked(null);
    if (banks.length === 1 && pending > 0) {
      setBlocked(t('bk.lastPending', { amount: num(pending) }));
      return;
    }
    setAsk(b);
  };

  return (
    <section aria-labelledby="banks-h" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="banks-h" className="flex items-center gap-2 text-xl font-extrabold tracking-[-0.02em]">
            <Landmark className="h-5 w-5 text-brand-600" aria-hidden />
            {t('bk.title')}
          </h2>
          <p className="text-[15px] text-ink/75">{t('bk.sub')}</p>
        </div>
        <SimTag />
      </div>
      {blocked && <Notice data={{ kind: 'danger', title: t('bk.cantDelete'), body: blocked }} onDismiss={() => setBlocked(null)} />}
      {banks.length === 0 && !adding && <Notice data={{ kind: 'info', title: t('bk.none') }} />}
      <ul className="flex flex-col gap-3">
        {banks.map((b) => (
          <li key={b.id} className={`${cardCls} flex flex-col gap-3 p-5 ${b.primary ? 'border-brand-500' : ''}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-ctl bg-lavender text-xs font-extrabold text-ink" aria-hidden>
                {b.bank === 'BofA' ? 'BofA' : b.bank.slice(0, 4)}
              </span>
              {editing === b.id ? (
                <form
                  className="flex flex-1 flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!draft.trim()) return;
                    update((a) => ({ ...a, banks: (a.banks ?? []).map((x) => (x.id === b.id ? { ...x, alias: draft.trim() } : x)) }));
                    setEditing(null);
                    toast({ kind: 'success', title: t('pf.saved') });
                  }}
                >
                  <label htmlFor={`ba-${b.id}`} className="sr-only">
                    {t('bk.alias')}
                  </label>
                  <input id={`ba-${b.id}`} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} autoFocus className="min-h-11 min-w-0 flex-1 rounded-ctl border border-line px-3 text-base" />
                  <Button type="submit" variant="primary">
                    {t('pf.save')}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                    {t('confirm.cancel')}
                  </Button>
                </form>
              ) : (
                <div className="min-w-0">
                  <p className="text-lg font-bold">{b.alias}</p>
                  <p className="text-sm text-ink/75">
                    {bankInfo(b.bank).name} · {bankInfo(b.bank).rail} · {t('bk.currencyShort')}: {b.currency}
                  </p>
                </div>
              )}
              {b.primary && (
                <span className="inline-flex items-center gap-1 rounded-full bg-lavender px-2.5 py-0.5 text-sm font-semibold">
                  <Star className="h-3.5 w-3.5 text-brand-600" aria-hidden />
                  {t('bk.primary')}
                </span>
              )}
            </div>
            <p className="text-[15px]">
              <span className="text-ink/75">{bankInfo(b.bank).rail === 'ACH' ? 'ACH' : 'CLABE'} </span>
              <span className="font-mono font-semibold">{displayNumber(b)}</span>
              <span className="text-ink/75"> · {b.holder}</span>
            </p>
            {editing !== b.id && (
              <div className="flex flex-wrap gap-1">
                <Button
                  variant="ghost"
                  onClick={() => {
                    setDraft(b.alias);
                    setEditing(b.id);
                  }}
                  icon={<Pencil className="h-4 w-4" aria-hidden />}
                >
                  {t('wl.editAlias')}
                </Button>
                {!b.primary && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      update((a) => ({ ...a, banks: (a.banks ?? []).map((x) => ({ ...x, primary: x.id === b.id })) }));
                      toast({ kind: 'success', title: t('bk.nowPrimary', { alias: b.alias }) });
                    }}
                    icon={<Star className="h-4 w-4 text-brand-600" aria-hidden />}
                  >
                    {t('bk.makePrimary')}
                  </Button>
                )}
                <Button variant="ghost" onClick={() => tryDelete(b)} icon={<Trash2 className="h-4 w-4 text-danger-fg" aria-hidden />}>
                  {t('pf.delete')}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <div className={`${cardCls} p-5 sm:p-6`}>
          <h3 className="mb-4 font-bold">{t('bk.add')}</h3>
          <BankForm
            holderDefault={account.company ?? account.name}
            first={banks.length === 0}
            onCancel={() => setAdding(false)}
            onSave={(nb) => {
              update((a) => {
                const list = a.banks ?? [];
                const next = nb.primary ? list.map((x) => ({ ...x, primary: false })) : list;
                return { ...a, banks: [...next, nb] };
              });
              setAdding(false);
              toast({ kind: 'success', title: t('bk.added', { alias: nb.alias }) });
            }}
          />
        </div>
      ) : (
        <div>
          <Button variant="primary" onClick={() => setAdding(true)}>
            {t('bk.add')}
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(ask)}
        title={t('bk.deleteTitle')}
        body={
          <div className="flex flex-col gap-2">
            <p>{t('bk.deleteBody', { alias: ask?.alias ?? '' })}</p>
            {ask?.primary && banks.length > 1 && <p className="font-semibold">{t('bk.deletePrimaryNote')}</p>}
          </div>
        }
        confirmLabel={t('pf.delete')}
        onClose={() => setAsk(null)}
        onConfirm={() => {
          const id = ask?.id;
          update((a) => {
            const rest = (a.banks ?? []).filter((x) => x.id !== id);
            if (rest.length && !rest.some((x) => x.primary)) rest[0] = { ...rest[0]!, primary: true };
            return { ...a, banks: rest };
          });
          setAsk(null);
          toast({ kind: 'success', title: t('pf.deleted') });
        }}
      />
    </section>
  );
}
