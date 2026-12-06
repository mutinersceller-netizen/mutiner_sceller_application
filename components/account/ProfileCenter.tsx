'use client';
import {
  AlertCircle,
  Bell,
  Landmark,
  LogOut,
  Brain,
  CheckCircle2,
  Fingerprint,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  UserRound,
  Wallet as WalletIcon,
} from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useI18n, type MsgKey } from '@/lib/client/i18n';
import type { Account, NotifyLevel, Wallet } from '@/lib/client/account';
import { useAssistant } from '../assistant/AssistantProvider';
import { PetAvatar, PETS } from '../assistant/pets';
import { MemoryManager } from '../treasury/Memory';
import { LangToggle } from '../TopBar';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { Button, Hash, Notice, SimTag, cardCls } from '../ui/primitives';
import { useAccount } from './AccountProvider';
import { WalletSetup } from './WalletSetup';
import { BanksBlock } from './Banks';
import { LogoMark } from '../Logo';

export type ProfileTab = 'data' | 'accounts' | 'memory' | 'assistant';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i;

// ------------------------------------------------------------------ Personal & business data
type FieldKey = 'name' | 'email' | 'company' | 'rfc' | 'ensName';

function Field({
  label,
  value,
  optional,
  mono,
  validate,
  onSave,
  onDelete,
}: {
  label: string;
  value?: string;
  optional?: boolean;
  mono?: boolean;
  validate?: (v: string) => string | null;
  onSave: (v: string) => void;
  onDelete?: () => void;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const id = `f-${label.replace(/\W+/g, '')}`;

  return (
    <div className="flex flex-col gap-2 border-b border-line py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink/75">
          {label}
          {optional && <span className="font-normal"> · {t('ob.optional')}</span>}
        </p>
        {editing ? (
          <form
            className="mt-2 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const v = draft.trim();
              const problem = !v && !optional ? t('pf.required') : v && validate ? validate(v) : null;
              if (problem) return setErr(problem);
              onSave(v);
              setEditing(false);
            }}
          >
            <label htmlFor={id} className="sr-only">
              {label}
            </label>
            <input
              id={id}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setErr(null);
              }}
              aria-invalid={Boolean(err)}
              autoFocus
              className={`min-h-11 rounded-ctl border bg-white px-3 text-base ${mono ? 'font-mono' : ''} ${err ? 'border-danger-fg' : 'border-line'}`}
            />
            {err && (
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <AlertCircle className="h-4 w-4 text-danger-fg" aria-hidden />
                {err}
              </span>
            )}
            <div className="flex gap-2">
              <Button type="submit" variant="primary">
                {t('pf.save')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                {t('confirm.cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <p className={`mt-0.5 font-semibold [overflow-wrap:anywhere] ${mono ? 'font-mono text-[15px]' : ''} ${value ? '' : 'text-ink/60'}`}>
            {value || t('pf.empty')}
          </p>
        )}
      </div>
      {!editing && (
        <div className="flex shrink-0 gap-1">
          <Button
            variant="ghost"
            onClick={() => {
              setDraft(value ?? '');
              setErr(null);
              setEditing(true);
            }}
            icon={<Pencil className="h-4 w-4" aria-hidden />}
          >
            {value ? t('mem.edit') : t('pf.add')}
          </Button>
          {optional && value && onDelete && (
            <Button variant="ghost" onClick={onDelete} icon={<Trash2 className="h-4 w-4 text-danger-fg" aria-hidden />}>
              {t('pf.delete')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function DataTab({ account }: { account: Account }) {
  const { t } = useI18n();
  const { update, destroy } = useAccount();
  const toast = useToast();
  const [ask, setAsk] = useState<null | 'company' | 'rfc' | 'account'>(null);
  const save = (k: FieldKey) => (v: string) => {
    update((a) => ({ ...a, [k]: v || undefined }));
    toast({ kind: 'success', title: t('pf.saved') });
  };
  const word = t('pf.deleteWord');

  return (
    <div className="flex flex-col gap-6">
      <section className={`${cardCls} px-5 sm:px-6`}>
        <Field label={t('pf.name')} value={account.name} onSave={save('name')} />
        <Field label={t('pf.email')} value={account.email} validate={(v) => (EMAIL.test(v) ? null : t('ob.errEmail'))} onSave={save('email')} />
        <Field label={t('pf.company')} value={account.company} optional onSave={save('company')} onDelete={() => setAsk('company')} />
        <Field label={t('pf.rfc')} value={account.rfc} optional mono validate={(v) => (RFC.test(v) ? null : t('pf.errRfc'))} onSave={(v) => save('rfc')(v.toUpperCase())} onDelete={() => setAsk('rfc')} />
        <Field label={t('pf.ens')} value={account.ensName} mono onSave={save('ensName')} />
        <div className="flex flex-col gap-1 py-4">
          <p className="text-sm font-semibold text-ink/75">{t('pf.access')}</p>
          <p className="inline-flex w-fit items-center gap-2 rounded-full border border-success-line bg-success-bg px-3 py-1 text-sm font-semibold">
            <Fingerprint className="h-4 w-4 text-success-fg" aria-hidden />
            {account.access === 'passkey' ? t('pf.passkeyOn') : t('pf.manualAccess')}
            {account.access === 'passkey' && <SimTag />}
          </p>
        </div>
      </section>

      <section aria-labelledby="dz" className="rounded-card border border-danger-line bg-white p-5 sm:p-6">
        <h3 id="dz" className="flex items-center gap-2 font-bold">
          <AlertCircle className="h-5 w-5 text-danger-fg" aria-hidden />
          {t('pf.dangerTitle')}
        </h3>
        <p className="mt-1 text-[15px] text-ink/80">{t('pf.dangerBody')}</p>
        <button
          type="button"
          onClick={() => setAsk('account')}
          className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-ctl border border-danger-line bg-danger-bg px-4 text-[15px] font-semibold text-ink hover:border-danger-fg"
        >
          <Trash2 className="h-4 w-4 text-danger-fg" aria-hidden />
          {t('pf.deleteAccount')}
        </button>
      </section>

      <ConfirmDialog
        open={ask === 'company' || ask === 'rfc'}
        title={t('pf.deleteFieldTitle')}
        body={<p>{t('pf.deleteFieldBody', { field: ask === 'rfc' ? t('pf.rfc') : t('pf.company') })}</p>}
        confirmLabel={t('pf.delete')}
        onClose={() => setAsk(null)}
        onConfirm={() => {
          const k = ask as 'company' | 'rfc';
          update((a) => ({ ...a, [k]: undefined }));
          setAsk(null);
          toast({ kind: 'success', title: t('pf.deleted') });
        }}
      />
      <ConfirmDialog
        open={ask === 'account'}
        title={t('pf.deleteAccountTitle')}
        body={
          <div className="flex flex-col gap-2">
            <p>{t('pf.deleteAccountBody')}</p>
            <p className="font-semibold">{t('pf.deleteAccountNote')}</p>
          </div>
        }
        confirmLabel={t('pf.deleteAccount')}
        typeToConfirm={word}
        onClose={() => setAsk(null)}
        onConfirm={() => {
          setAsk(null);
          destroy();
        }}
      />
    </div>
  );
}

// ------------------------------------------------------------------ Wallets
function WalletsTab({ account }: { account: Account }) {
  const { t, num } = useI18n();
  const { update } = useAccount();
  const toast = useToast();
  const { snapshot } = useAssistant();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [blocked, setBlocked] = useState<string | null>(null);
  const [ask, setAsk] = useState<Wallet | null>(null);
  const pending = snapshot.supplier?.balance ?? 0;

  const tryDelete = (w: Wallet) => {
    setBlocked(null);
    if (account.wallets.length === 1) {
      setBlocked(pending > 0 ? t('wl.lastWithBalance', { amount: num(pending) }) : t('wl.last'));
      return;
    }
    if (w.primary) {
      setBlocked(t('wl.primaryFirst'));
      return;
    }
    setAsk(w);
  };

  return (
    <section aria-labelledby="wallets-h" className="flex flex-col gap-3">
      <div>
        <h2 id="wallets-h" className="flex items-center gap-2 text-xl font-extrabold tracking-[-0.02em]">
          <WalletIcon className="h-5 w-5 text-brand-600" aria-hidden />
          {t('wl.title')}
        </h2>
        <p className="text-[15px] text-ink/75">{t('wl.ensNote', { ens: account.ensName })}</p>
      </div>
      {blocked && <Notice data={{ kind: 'danger', title: t('wl.cantDelete'), body: blocked }} onDismiss={() => setBlocked(null)} />}
      <ul className="flex flex-col gap-3">
        {account.wallets.map((w) => (
          <li key={w.id} className={`${cardCls} flex flex-col gap-3 p-5 ${w.primary ? 'border-brand-500' : ''}`}>
            <div className="flex flex-wrap items-center gap-2">
              <WalletIcon className="h-5 w-5 text-brand-600" aria-hidden />
              {editing === w.id ? (
                <form
                  className="flex flex-1 flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!draft.trim()) return;
                    update((a) => ({ ...a, wallets: a.wallets.map((x) => (x.id === w.id ? { ...x, alias: draft.trim() } : x)) }));
                    setEditing(null);
                    toast({ kind: 'success', title: t('pf.saved') });
                  }}
                >
                  <label htmlFor={`al-${w.id}`} className="sr-only">
                    {t('wl.alias')}
                  </label>
                  <input id={`al-${w.id}`} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} autoFocus className="min-h-11 min-w-0 flex-1 rounded-ctl border border-line px-3 text-base" />
                  <Button type="submit" variant="primary">
                    {t('pf.save')}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                    {t('confirm.cancel')}
                  </Button>
                </form>
              ) : (
                <p className="text-lg font-bold">{w.alias}</p>
              )}
              {w.primary && (
                <span className="inline-flex items-center gap-1 rounded-full bg-lavender px-2.5 py-0.5 text-sm font-semibold">
                  <Star className="h-3.5 w-3.5 text-brand-600" aria-hidden />
                  {t('wl.primary')}
                </span>
              )}
              {w.origin === 'metamask' ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-success-line bg-success-bg px-2.5 py-0.5 text-sm font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5 text-success-fg" aria-hidden />
                  MetaMask
                </span>
              ) : (
                <SimTag />
              )}
            </div>
            <Hash value={w.address} />
            {editing !== w.id && (
              <div className="flex flex-wrap gap-1">
                <Button
                  variant="ghost"
                  onClick={() => {
                    setDraft(w.alias);
                    setEditing(w.id);
                  }}
                  icon={<Pencil className="h-4 w-4" aria-hidden />}
                >
                  {t('wl.editAlias')}
                </Button>
                {!w.primary && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      update((a) => ({ ...a, wallets: a.wallets.map((x) => ({ ...x, primary: x.id === w.id })) }));
                      toast({ kind: 'success', title: t('wl.nowPrimary', { alias: w.alias }) });
                    }}
                    icon={<Star className="h-4 w-4 text-brand-600" aria-hidden />}
                  >
                    {t('wl.makePrimary')}
                  </Button>
                )}
                <Button variant="ghost" onClick={() => tryDelete(w)} icon={<Trash2 className="h-4 w-4 text-danger-fg" aria-hidden />}>
                  {t('pf.delete')}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <div className={`${cardCls} p-5 sm:p-6`}>
          <h3 className="mb-4 font-bold">{t('wl.add')}</h3>
          <WalletSetup
            defaultAlias={account.wallets.length === 1 ? t('wl.defaultSecond') : t('wl.defaultN', { n: String(account.wallets.length + 1) })}
            onCancel={() => setAdding(false)}
            onDone={(w) => {
              update((a) => ({ ...a, wallets: [...a.wallets, { ...w, primary: false }] }));
              setAdding(false);
              toast({ kind: 'success', title: t('wl.added', { alias: w.alias }) });
            }}
          />
        </div>
      ) : (
        <div>
          <Button variant="primary" onClick={() => setAdding(true)} icon={<Plus className="h-5 w-5" aria-hidden />}>
            {t('wl.add')}
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(ask)}
        title={t('wl.deleteTitle')}
        body={<p>{t('wl.deleteBody', { alias: ask?.alias ?? '' })}</p>}
        confirmLabel={t('pf.delete')}
        onClose={() => setAsk(null)}
        onConfirm={() => {
          const id = ask?.id;
          update((a) => ({ ...a, wallets: a.wallets.filter((x) => x.id !== id) }));
          setAsk(null);
          toast({ kind: 'success', title: t('pf.deleted') });
        }}
      />
    </section>
  );
}

/** Bridge graphic: bank account ⇄ Mútiner Sceller ⇄ digital wallet. */
function Bridge() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center gap-2 py-2 text-center" role="note">
      <div className="flex items-center gap-2" aria-hidden>
        <span className="grid h-10 w-10 place-items-center rounded-full bg-lavender">
          <Landmark className="h-5 w-5 text-brand-600" />
        </span>
        <span className="h-0.5 w-10 rounded bg-line sm:w-16" />
        <span className="grid h-12 w-12 place-items-center rounded-full border border-line bg-white">
          <LogoMark size={30} />
        </span>
        <span className="h-0.5 w-10 rounded bg-line sm:w-16" />
        <span className="grid h-10 w-10 place-items-center rounded-full bg-lavender">
          <WalletIcon className="h-5 w-5 text-brand-600" />
        </span>
      </div>
      <p className="max-w-xl text-sm text-ink/80">{t('bk.bridge')}</p>
    </div>
  );
}

function AccountsTab({ account }: { account: Account }) {
  return (
    <div className="flex flex-col gap-6">
      <BanksBlock account={account} />
      <Bridge />
      <WalletsTab account={account} />
    </div>
  );
}

// ------------------------------------------------------------------ Assistant & settings
function AssistantTab({ account }: { account: Account }) {
  const { t, l } = useI18n();
  const { update } = useAccount();
  const a = useAssistant();
  const levels: NotifyLevel[] = ['all', 'important', 'off'];

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="pet-h" className={`${cardCls} p-5 sm:p-6`}>
        <h3 id="pet-h" className="font-bold">{t('st.pet')}</h3>
        <p className="mt-1 text-[15px] text-ink/75">{t('st.petBody')}</p>
        <div role="radiogroup" aria-labelledby="pet-h" className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {PETS.map((p) => {
            const on = a.pet === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => a.setPet(p.id)}
                className={`flex flex-col items-center gap-2 rounded-card border p-3 font-semibold transition-colors ${on ? 'border-brand-500 bg-lavender' : 'border-line bg-white hover:border-brand-500'}`}
              >
                <PetAvatar pet={p.id} size={64} ring={on} />
                {l(p.name)}
                {on && <CheckCircle2 className="h-4 w-4 text-brand-600" aria-hidden />}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="lang-h" className={`${cardCls} flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div>
          <h3 id="lang-h" className="font-bold">{t('st.lang')}</h3>
          <p className="text-[15px] text-ink/75">{t('st.langBody')}</p>
        </div>
        <LangToggle />
      </section>

      <fieldset className={`${cardCls} p-5 sm:p-6`}>
        <legend className="sr-only">{t('st.notify')}</legend>
        <h3 aria-hidden className="flex items-center gap-2 font-bold">
          <Bell className="h-5 w-5 text-brand-600" aria-hidden />
          {t('st.notify')}
        </h3>
        <div className="mt-3 flex flex-col gap-2">
          {levels.map((lv) => (
            <label key={lv} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-ctl border p-3 ${account.settings.notify === lv ? 'border-brand-500 bg-lavender' : 'border-line'}`}>
              <input
                type="radio"
                name="notify"
                checked={account.settings.notify === lv}
                onChange={() => update((x) => ({ ...x, settings: { ...x.settings, notify: lv } }))}
                className="mt-1 h-4 w-4 accent-[#5A52E8]"
              />
              <span>
                <span className="block font-semibold">{t(`st.n.${lv}` as MsgKey)}</span>
                <span className="block text-sm text-ink/75">{t(`st.n.${lv}Body` as MsgKey)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <section aria-labelledby="auth-h" className={`${cardCls} p-5 sm:p-6`}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="auth-h" className="flex items-center gap-2 font-bold">
              <ShieldCheck className="h-5 w-5 text-brand-600" aria-hidden />
              {t('st.auth')}
            </h3>
            <p className="mt-1 text-[15px] text-ink/75">{t('st.authBody')}</p>
          </div>
          <span
            role="switch"
            aria-checked="true"
            aria-disabled="true"
            aria-labelledby="auth-h"
            className="relative inline-flex h-8 w-14 shrink-0 items-center rounded-full bg-brand-600"
          >
            <span className="absolute right-1 grid h-6 w-6 place-items-center rounded-full bg-white">
              <Lock className="h-3.5 w-3.5 text-brand-600" aria-hidden />
            </span>
          </span>
        </div>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ Shell with accessible tabs
export function ProfileCenter({ tab, onTab, onSignOut }: { tab: ProfileTab; onTab: (t: ProfileTab) => void; onSignOut: () => void }) {
  const { t } = useI18n();
  const { account } = useAccount();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  if (!account) return null;
  const tabs: { id: ProfileTab; label: string; icon: ReactNode }[] = [
    { id: 'data', label: t('pf.tabData'), icon: <UserRound className="h-4 w-4" aria-hidden /> },
    { id: 'accounts', label: t('pf.tabAccounts'), icon: <WalletIcon className="h-4 w-4" aria-hidden /> },
    { id: 'memory', label: t('pf.tabMemory'), icon: <Brain className="h-4 w-4" aria-hidden /> },
    { id: 'assistant', label: t('pf.tabAssistant'), icon: <ShieldCheck className="h-4 w-4" aria-hidden /> },
  ];
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.altKey || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return; // Alt+← is "Back"
    const n = (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
    onTab(tabs[n]!.id);
    refs.current[tabs[n]!.id]?.focus();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className={`${cardCls} flex items-center gap-4 border-l-[6px] border-l-brand-500 p-5 sm:p-6`}>
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-ink text-lg font-bold text-white">
            {account.name
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0])
              .join('')
              .toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-[-0.02em] sm:text-3xl">{t('pf.title')}</h1>
            <p className="truncate text-ink/75">
              {account.name} · {account.email}
            </p>
          </div>
        </div>
      </div>

      <div role="tablist" aria-label={t('pf.title')} className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
        {tabs.map((x, i) => {
          const on = tab === x.id;
          return (
            <button
              key={x.id}
              ref={(el) => {
                refs.current[x.id] = el;
              }}
              role="tab"
              id={`tab-${x.id}`}
              aria-selected={on}
              aria-controls={`panel-${x.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => onTab(x.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={`-mb-px inline-flex min-h-12 shrink-0 items-center gap-2 border-b-2 px-3 text-[15px] font-semibold ${
                on ? 'border-brand-600 text-ink' : 'border-transparent text-ink/70 hover:text-ink'
              }`}
            >
              <span className={on ? 'text-brand-600' : ''}>{x.icon}</span>
              {x.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'data' && <DataTab account={account} />}
        {tab === 'accounts' && <AccountsTab account={account} />}
        {tab === 'memory' && <MemoryManager />}
        {tab === 'assistant' && <AssistantTab account={account} />}
      </div>

      <section aria-labelledby="so-h" className={`${cardCls} mt-4 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div>
          <h2 id="so-h" className="font-bold">{t('so.zoneTitle')}</h2>
          <p className="text-[15px] text-ink/75">{t('so.zoneBody')}</p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-ctl border border-danger-line bg-white px-4 text-[15px] font-semibold text-danger-fg hover:bg-danger-bg"
        >
          <LogOut className="h-4 w-4" aria-hidden />
          {t('so.signOut')}
        </button>
      </section>
    </div>
  );
}
