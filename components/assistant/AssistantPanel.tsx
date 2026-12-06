'use client';
import { AlertCircle, Ban, CheckCircle2, ExternalLink, Info, Palette, Send, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useI18n, type MsgKey } from '@/lib/client/i18n';
import { setMemoryState } from '@/lib/client/memory';
import type { TxRef } from '@/lib/types';
import { useAssistant, type AppEvent, type Msg, type Reply } from './AssistantProvider';
import { PetAvatar, PETS } from './pets';
import { ReceiptButton } from '../receipt/ReceiptButton';
import type { ReceiptData } from '@/lib/client/receipt';

type Tone = 'proactive' | 'success' | 'danger' | 'neutral' | 'learning';
interface Rendered {
  tag?: { tone: Tone; label: string };
  title?: string;
  paras: string[];
  bullets?: string[];
  note?: string;
  link?: TxRef;
  receipt?: ReceiptData;
}

const DAILY = 0.052 / 365;

/** Builds every assistant text at render time, so switching ES/EN re-translates the whole history. */
function useRenderers() {
  const { lang, t, l, usd, num } = useI18n();
  const L = (es: string, en: string) => (lang === 'es' ? es : en);
  const confirmNote = L(
    'Recuerda: ningún movimiento de dinero ocurre sin tu confirmación explícita.',
    'Remember: no money moves without your explicit confirmation.',
  );

  const event = (e: AppEvent): Rendered => {
    switch (e.type) {
      case 'opportunity':
        return {
          tag: { tone: 'proactive', label: t('as.tag.proactive') },
          title: L('Encontré una oportunidad para tu capital', 'I found an opportunity for your capital'),
          paras: [
            L(
              `Puedes invertir ${usd(e.deposit)} al 5.2% APY y conservar ${usd(e.keep)} disponibles para operar. Eso genera alrededor de ${usd(e.deposit * DAILY)} al día.`,
              `You can invest ${usd(e.deposit)} at 5.2% APY and keep ${usd(e.keep)} available to operate. That earns about ${usd(e.deposit * DAILY)} a day.`,
            ),
            L('Revísala en el panel y apruébala solo si estás de acuerdo.', 'Review it on the dashboard and approve it only if you agree.'),
          ],
        };
      case 'tokensReceived':
        return {
          tag: { tone: 'success', label: t('as.tag.received') },
          title: L(`Recibiste ${num(e.amount)} TKN-USD`, `You received ${num(e.amount)} TKN-USD`),
          paras: [L('Están respaldados 1:1 y verificados en Hedera. Puedes canjearlos por dólares cuando quieras.', 'They are backed 1:1 and verified on Hedera. You can redeem them for dollars whenever you like.')],
        };
      case 'placementExecuted':
        return {
          tag: { tone: 'success', label: t('as.tag.executed') },
          title: t('ok.placementTitle'),
          paras: [t('ok.placement', { amount: usd(e.deposit), keep: usd(e.keep) })],
          link: e.tx,
          receipt: e.receipt,
        };
      case 'placementRejected':
        return {
          tag: { tone: 'neutral', label: t('as.tag.rejected') },
          title: t('ok.rejectTitle'),
          paras: [t('ok.reject')],
        };
      case 'tokenPaid':
        return {
          tag: { tone: 'success', label: t('as.tag.executed') },
          title: t('ok.tokenTitle'),
          paras: [t('ok.token', { supplier: e.supplier, amount: num(e.amount), invested: usd(e.invested) })],
          link: e.tx,
          receipt: e.receipt,
        };
      case 'fiatPaid':
        return {
          tag: { tone: 'success', label: t('as.tag.executed') },
          title: t('ok.fiatTitle'),
          paras: [t('ok.fiat', { amount: usd(e.amount), supplier: e.supplier, folio: e.folio })],
          link: e.tx,
        };
      case 'redeemed':
        return {
          tag: { tone: 'success', label: t('as.tag.executed') },
          title: t('ok.redeemTitle'),
          paras: [t('ok.redeem', { tokens: num(e.tokens), amount: usd(e.amount), account: e.account, folio: e.folio })],
          link: e.tx,
          receipt: e.receipt,
        };
      case 'blocked':
        return { tag: { tone: 'danger', label: t('as.tag.blocked') }, paras: [l(e.reason)] };
    }
  };

  const summaryLine = (e: AppEvent): string => {
    switch (e.type) {
      case 'opportunity':
        return L(`Detecté la oportunidad de invertir ${usd(e.deposit)}.`, `I detected the chance to invest ${usd(e.deposit)}.`);
      case 'tokensReceived':
        return L(`Recibiste ${num(e.amount)} TKN-USD.`, `You received ${num(e.amount)} TKN-USD.`);
      case 'placementExecuted':
        return L(`Activaste la estrategia: ${usd(e.deposit)} invertidos.`, `You activated the strategy: ${usd(e.deposit)} invested.`);
      case 'placementRejected':
        return L('Rechazaste una propuesta de inversión.', 'You rejected an investment proposal.');
      case 'tokenPaid':
        return L(`Pagaste ${num(e.amount)} TKN-USD a ${e.supplier}.`, `You paid ${num(e.amount)} TKN-USD to ${e.supplier}.`);
      case 'fiatPaid':
        return L(`Pagaste ${usd(e.amount)} a ${e.supplier} por transferencia (folio ${e.folio}).`, `You paid ${usd(e.amount)} to ${e.supplier} by transfer (ref. ${e.folio}).`);
      case 'redeemed':
        return L(`Canjeaste ${num(e.tokens)} TKN-USD por ${usd(e.amount)} (folio ${e.folio}).`, `You redeemed ${num(e.tokens)} TKN-USD for ${usd(e.amount)} (ref. ${e.folio}).`);
      case 'blocked':
        return L('Una operación quedó bloqueada por política.', 'An operation was blocked by policy.');
    }
  };

  const reply = (r: Reply): Rendered => {
    const s = r.snap;
    const tr = s.treasury;
    const sup = s.supplier;
    switch (r.intent) {
      case 'whyToken': {
        const pending = (s.invoices ?? []).filter((i) => i.suggestion === 'token' && (i.status === 'pending' || i.status === 'blocked'));
        return {
          paras: [
            L(
              'Pagar con TKN-USD te deja cumplir hoy sin sacar dinero del instrumento. El token está respaldado 1:1 por tu capital invertido y el proveedor lo canjea por dólares cuando quiera.',
              'Paying with TKN-USD lets you pay today without pulling money out of the instrument. The token is backed 1:1 by your invested capital, and the supplier redeems it for dollars whenever it wants.',
            ),
            tr && tr.principal > 0
              ? L(
                  `Mientras tanto, tus ${usd(tr.principal)} siguen generando cerca de ${usd(tr.principal * DAILY)} al día.`,
                  `Meanwhile, your ${usd(tr.principal)} keeps earning about ${usd(tr.principal * DAILY)} a day.`,
                )
              : L(
                  'Antes necesitas aprobar la estrategia de tesorería: sin capital invertido no hay respaldo para emitir tokens (regla R6).',
                  'First you need to approve the treasury strategy: without invested capital there is no backing to issue tokens (rule R6).',
                ),
          ],
          bullets: pending.length
            ? pending.map((i) =>
                L(`${i.supplier}: ${usd(i.amount)}, ${i.floatDays} días de float`, `${i.supplier}: ${usd(i.amount)}, ${i.floatDays} days of float`),
              )
            : undefined,
          note: confirmNote,
        };
      }
      case 'prioritizeLiquidity':
        return {
          paras: [
            L(
              `Entendido. Esta semana daré prioridad a mantener efectivo disponible${tr ? `: hoy tienes ${usd(tr.liquid)} y tu reserva mínima es ${usd(100_000)}` : ''}.`,
              `Got it. This week I'll prioritize keeping cash available${tr ? `: today you have ${usd(tr.liquid)} and your minimum reserve is ${usd(100_000)}` : ''}.`,
            ),
            L(
              'Si una propuesta reduce tu liquidez más de lo que necesitas, te lo señalaré antes de que la apruebes. Esto no cambia las reglas ni mueve dinero.',
              "If a proposal lowers your liquidity more than you need, I'll flag it before you approve it. This doesn't change the rules or move money.",
            ),
          ],
        };
      case 'summary': {
        const lines = r.events.map(summaryLine);
        const now = tr
          ? L(
              `Ahora mismo: ${usd(tr.liquid)} disponibles y ${usd(tr.principal)} invertidos.`,
              `Right now: ${usd(tr.liquid)} available and ${usd(tr.principal)} invested.`,
            )
          : sup
            ? L(`Tu saldo actual es ${num(sup.balance)} TKN-USD.`, `Your current balance is ${num(sup.balance)} TKN-USD.`)
            : undefined;
        return {
          paras: [lines.length ? L('Esto es lo que pasó hoy:', "Here's what happened today:") : L('Todavía no hay movimientos hoy.', 'No activity yet today.')],
          bullets: lines.length ? lines : undefined,
          note: now,
        };
      }
      case 'whenTransfer': {
        const last = sup?.history.find((h) => h.kind === 'redeemed');
        if (last)
          return {
            paras: [
              L(
                `Tu última transferencia de ${usd(last.amount)}${last.folio ? ` (folio ${last.folio})` : ''} ya se envió a tu cuenta bancaria principal.`,
                `Your latest transfer of ${usd(last.amount)}${last.folio ? ` (ref. ${last.folio})` : ''} has already been sent to your primary bank account.`,
              ),
              L(
                'En esta demo el banco es simulado. En producción, una transferencia SPEI normalmente llega en minutos dentro del horario bancario.',
                'In this demo the bank is simulated. In production, a SPEI transfer usually arrives within minutes during banking hours.',
              ),
            ],
          };
        return {
          paras: [
            sup && sup.balance > 0
              ? L(
                  `Aún no has canjeado. Tienes ${num(sup.balance)} TKN-USD; al canjearlos, la transferencia sale en cuanto se confirma la quema en Hedera, en unos segundos.`,
                  `You haven't redeemed yet. You have ${num(sup.balance)} TKN-USD; when you redeem, the transfer goes out as soon as the burn is confirmed on Hedera, within seconds.`,
                )
              : L('Todavía no tienes pagos por canjear.', "You don't have payments to redeem yet."),
          ],
          note: confirmNote,
        };
      }
      case 'backing':
        if (sup)
          return {
            paras: [
              L(
                `Tus ${num(sup.balance)} TKN-USD equivalen a ${usd(sup.balance)}. Están respaldados 1:1: el contrato solo permite emitir tokens mientras el capital invertido de tu cliente los cubra (regla R6, verificada en Hedera).`,
                `Your ${num(sup.balance)} TKN-USD equal ${usd(sup.balance)}. They're backed 1:1: the contract only allows issuing tokens while your client's invested capital covers them (rule R6, verified on Hedera).`,
              ),
            ],
          };
        return {
          paras: [
            tr
              ? L(
                  `Hay ${num(tr.tokenSupply)} TKN-USD en circulación y ${usd(tr.backing)} invertidos que los respaldan.`,
                  `There are ${num(tr.tokenSupply)} TKN-USD outstanding, backed by ${usd(tr.backing)} invested.`,
                )
              : L('Todavía estoy leyendo los saldos.', "I'm still reading the balances."),
          ],
        };
      case 'balance':
        return {
          paras: [
            tr
              ? L(
                  `Tienes ${usd(tr.liquid)} disponibles, ${usd(tr.principal)} invertidos al 5.2% APY y ${usd(tr.accrued, 4)} de rendimiento generado (simulado).`,
                  `You have ${usd(tr.liquid)} available, ${usd(tr.principal)} invested at 5.2% APY and ${usd(tr.accrued, 4)} in yield earned (simulated).`,
                )
              : sup
                ? L(`Tu saldo es ${num(sup.balance)} TKN-USD, equivalente a ${usd(sup.balance)}.`, `Your balance is ${num(sup.balance)} TKN-USD, worth ${usd(sup.balance)}.`)
                : L('Todavía estoy leyendo los saldos.', "I'm still reading the balances."),
          ],
        };
      case 'moveMoney':
        return {
          paras: [
            L(
              'No puedo mover dinero por mi cuenta: cada operación necesita tu confirmación explícita en pantalla.',
              "I can't move money on my own: every operation needs your explicit confirmation on screen.",
            ),
            s.role === 'collect'
              ? L('Para canjear tus tokens, usa «Canjear por transferencia bancaria (fiat)».', 'To redeem your tokens, use "Redeem via bank transfer (fiat)".')
              : L(
                  'Para invertir, usa «Aprobar estrategia de tesorería». Para pagar, usa el botón de cada factura.',
                  'To invest, use "Approve treasury strategy". To pay, use the button on each invoice.',
                ),
          ],
        };
      case 'greeting':
        return {
          paras: [
            L(
              '¡Hola! ¿En qué te ayudo? Puedo explicarte tus saldos, por qué conviene cada forma de pago o resumir tus movimientos.',
              'Hi! How can I help? I can explain your balances, why each payment method makes sense, or summarize your activity.',
            ),
          ],
        };
      case 'help':
        return {
          paras: [L('No estoy seguro de haber entendido. Puedo ayudarte con:', "I'm not sure I understood. I can help with:")],
          bullets: [
            L('tus saldos y rendimiento', 'your balances and yield'),
            L('por qué conviene pagar con token', 'why paying with the token makes sense'),
            L('el respaldo 1:1 de los tokens', "the tokens' 1:1 backing"),
            L('cuándo llega una transferencia', 'when a transfer arrives'),
            L('un resumen de tus movimientos de hoy', "a summary of today's activity"),
          ],
        };
    }
  };

  const greeting = (): Rendered => ({
    paras: [
      L(
        'Hola, soy Mútiner AI. Analizo tu tesorería y tus cobros en tiempo real y aquí registro cada decisión, con su comprobante.',
        "Hi, I'm Mútiner AI. I analyze your treasury and collections in real time, and I log every decision here with its receipt.",
      ),
      L('Nunca muevo dinero sin tu confirmación.', 'I never move money without your confirmation.'),
    ],
  });

  return { event, reply, greeting };
}

const tagCls: Record<Tone, string> = {
  proactive: 'bg-lavender',
  success: 'bg-success-bg border border-success-line',
  danger: 'bg-danger-bg border border-danger-line',
  neutral: 'bg-canvas border border-line',
  learning: 'bg-lavender',
};
const tagIcon: Record<Tone, ReactNode> = {
  proactive: <Sparkles className="h-3.5 w-3.5 text-brand-600" aria-hidden />,
  success: <CheckCircle2 className="h-3.5 w-3.5 text-success-fg" aria-hidden />,
  danger: <AlertCircle className="h-3.5 w-3.5 text-danger-fg" aria-hidden />,
  neutral: <Ban className="h-3.5 w-3.5" aria-hidden />,
  learning: <Info className="h-3.5 w-3.5 text-brand-600" aria-hidden />,
};

function Bubble({ r, time }: { r: Rendered; time: string }) {
  const { t } = useI18n();
  const card = r.tag && r.tag.tone !== 'proactive';
  return (
    <div
      className={`min-w-0 max-w-[85%] rounded-2xl rounded-tl-md p-3 text-[15px] leading-relaxed text-ink ${
        card && r.tag?.tone === 'success'
          ? 'border border-success-line bg-white'
          : card && r.tag?.tone === 'danger'
            ? 'border border-danger-line bg-white'
            : 'border border-line bg-white'
      }`}
    >
      {r.tag && (
        <span className={`mb-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${tagCls[r.tag.tone]}`}>
          {tagIcon[r.tag.tone]}
          {r.tag.label}
        </span>
      )}
      {r.title && <p className="font-bold">{r.title}</p>}
      {r.paras.map((p, i) => (
        <p key={i} className={i ? 'mt-1.5' : ''}>
          {p}
        </p>
      ))}
      {r.bullets && (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
          {r.bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      )}
      {r.note && (
        <p className="mt-2 flex items-start gap-1.5 text-sm text-ink/80">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          {r.note}
        </p>
      )}
      {r.link && (
        <a
          href={r.link.url}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4"
        >
          {t('notice.receipt')}: <span className="font-mono">{(r.link.txId ?? r.link.hash ?? '').slice(0, 22)}</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      )}
      {r.receipt && <ReceiptButton data={r.receipt} className="mt-1" />}
      <p className="mt-1 text-right text-xs text-ink/70">{time}</p>
    </div>
  );
}

/** Floating action button (WhatsApp style) + persistent chat panel. */
export function Assistant({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const { t, l, locale } = useI18n();
  const a = useAssistant();
  const R = useRenderers();
  const [draft, setDraft] = useState('');
  const fabRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const petName = l(PETS.find((p) => p.id === a.pet)!.name);
  const wasOpen = useRef(a.open);

  useEffect(() => {
    if (a.open) inputRef.current?.focus();
    else if (wasOpen.current) fabRef.current?.focus();
    wasOpen.current = a.open;
  }, [a.open]);

  const { open, setOpen } = a;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return; // a modal or drawer handles its own Esc
      setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [a.messages.length, a.typing, a.open]);

  const time = (ms: number) => new Date(ms).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    a.send(draft);
    setDraft('');
  };

  const chips: MsgKey[] =
    a.snapshot.role === 'collect' ? ['as.chip.whenFiat', 'as.chip.backing', 'as.chip.summary'] : ['as.chip.whyToken', 'as.chip.liquidity', 'as.chip.summary'];

  const learn = (m: Extract<Msg, { kind: 'learning' }>, choice: 'remembered' | 'today') => {
    a.chooseLearning(m.id, choice);
    try {
      if (choice === 'remembered') {
        localStorage.setItem('ms.memory.inline', 'remembered');
        setMemoryState('liquidity', 'fact');
      } else sessionStorage.setItem('ms.memory.inline', 'today');
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      {/* z-[45]: above the page and header (z-40), below modals and drawers (z-50) so it never covers their buttons. */}
      {!a.open && (
        <div className="group fixed bottom-6 right-6 z-[45]" data-tour="assistant-fab">
          <span
            role="tooltip"
            id={`${panelId}-tip`}
            className="pointer-events-none absolute bottom-1/2 right-[68px] translate-y-1/2 whitespace-nowrap rounded-ctl bg-ink px-3 py-2 text-sm font-semibold text-white opacity-0 shadow-lg transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          >
            {t('as.fab')}
          </span>
          <button
            ref={fabRef}
            type="button"
            onClick={() => a.setOpen(true)}
            aria-label={a.unread ? `${t('as.fab')} · ${t('as.newMsgs', { n: String(a.unread) })}` : t('as.fab')}
            aria-describedby={`${panelId}-tip`}
            aria-expanded={false}
            aria-controls={panelId}
            className="relative grid h-16 w-16 place-items-center rounded-full border-2 border-brand-500 bg-ink shadow-[0_8px_24px_rgba(22,25,59,0.35),0_0_0_4px_rgba(108,99,255,0.18)] transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
          >
            <PetAvatar pet={a.pet} size={48} />
            {a.unread > 0 && (
              <>
                <span aria-hidden className="absolute -right-0.5 -top-0.5 h-6 w-6 animate-ping rounded-full bg-brand-500 opacity-40" />
                <span
                  aria-hidden
                  className="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full border-2 border-white bg-brand-600 px-1 text-xs font-bold text-white"
                >
                  {a.unread}
                </span>
              </>
            )}
          </button>
        </div>
      )}

      {a.open && (
        <section
          id={panelId}
          role="dialog"
          aria-label={`${t('as.name')} · ${t('as.status')}`}
          className="fixed inset-0 z-[45] flex flex-col bg-canvas sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[min(680px,calc(100dvh-3rem))] sm:w-[400px] sm:overflow-hidden sm:rounded-card sm:border sm:border-line sm:shadow-2xl"
        >
          <header className="flex items-center gap-3 border-b border-line bg-white px-4 py-3">
            <PetAvatar pet={a.pet} size={44} ring />
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-tight">{t('as.name')}</p>
              <p className="flex items-center gap-1.5 text-sm text-ink/75">
                <span aria-hidden className="h-2 w-2 rounded-full bg-success-fg" />
                {t('as.status')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => a.setPickerOpen(!a.pickerOpen)}
              aria-expanded={a.pickerOpen}
              aria-controls={`${panelId}-pets`}
              className="inline-flex h-11 w-11 items-center justify-center rounded-ctl hover:bg-lavender"
              aria-label={`${t('as.changePet')} (${petName})`}
              title={t('as.changePet')}
            >
              <Palette className="h-5 w-5 text-brand-600" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => a.setOpen(false)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-ctl hover:bg-lavender"
              aria-label={t('as.close')}
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </header>

          {a.pickerOpen && (
            <div id={`${panelId}-pets`} className="border-b border-line bg-white px-4 py-3">
              <p className="mb-2 text-sm font-semibold">{t('as.pickTitle')}</p>
              <div role="radiogroup" aria-label={t('as.pickTitle')} className="flex flex-wrap gap-2">
                {PETS.map((p) => {
                  const selected = a.pet === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => a.setPet(p.id)}
                      className={`flex min-h-11 flex-col items-center gap-1 rounded-ctl border px-2 py-1.5 text-xs font-semibold ${
                        selected ? 'border-brand-500 bg-lavender' : 'border-line bg-white hover:border-brand-500'
                      }`}
                    >
                      <PetAvatar pet={p.id} size={36} />
                      {l(p.name)}
                    </button>
                  );
                })}
              </div>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    a.setOpen(false);
                    onOpenSettings();
                  }}
                  className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
                >
                  {t('as.settings')}
                </button>
              )}
            </div>
          )}

          <div ref={listRef} role="log" aria-live="polite" aria-relevant="additions" className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
            {a.messages.map((m) => {
              if (m.from === 'user') {
                return (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-brand-600 p-3 text-[15px] leading-relaxed text-white">
                      <span className="sr-only">{t('as.you')}: </span>
                      {m.text}
                      <p className="mt-1 text-right text-xs text-white/90">{time(m.at)}</p>
                    </div>
                  </div>
                );
              }
              let body: ReactNode;
              if (m.kind === 'greeting') body = <Bubble r={R.greeting()} time={time(m.at)} />;
              else if (m.kind === 'event') body = <Bubble r={R.event(m.event)} time={time(m.at)} />;
              else if (m.kind === 'reply') body = <Bubble r={R.reply(m.reply)} time={time(m.at)} />;
              else
                body = (
                  <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-brand-500 bg-white p-3 text-[15px] text-ink">
                    <span className={`mb-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${tagCls.learning}`}>
                      {tagIcon.learning}
                      {t('as.tag.learning')}
                    </span>
                    <p className="font-semibold">{t('as.learnAsk')}</p>
                    <p className="mt-1 italic">{l({ es: '«Priorizar la liquidez de corto plazo para pagos operativos»', en: '“Prioritize short-term liquidity for operating payments”' })}</p>
                    {m.choice ? (
                      <p role="status" className="mt-2 flex items-center gap-1.5 text-sm font-semibold">
                        <CheckCircle2 className="h-4 w-4 text-success-fg" aria-hidden />
                        {m.choice === 'remembered' ? t('as.learnRemembered') : t('as.learnToday')}
                      </p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => learn(m, 'remembered')}
                          className="min-h-11 rounded-ctl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
                        >
                          {t('as.remember')}
                        </button>
                        <button
                          type="button"
                          onClick={() => learn(m, 'today')}
                          className="min-h-11 rounded-ctl border border-line bg-white px-4 text-sm font-semibold hover:bg-lavender"
                        >
                          {t('as.today')}
                        </button>
                      </div>
                    )}
                    <p className="mt-2 text-sm text-ink/80">{t('mem.note')}</p>
                    <p className="mt-1 text-right text-xs text-ink/70">{time(m.at)}</p>
                  </div>
                );
              return (
                <div key={m.id} className="flex items-start gap-2">
                  <PetAvatar pet={a.pet} size={32} />
                  {body}
                </div>
              );
            })}
            {a.typing && (
              <div className="flex items-center gap-2" role="status">
                <PetAvatar pet={a.pet} size={32} />
                <span className="rounded-2xl rounded-tl-md border border-line bg-white px-3 py-2 text-sm text-ink/80">
                  {t('as.typing', { name: t('as.name') })}
                </span>
              </div>
            )}
          </div>

          <div className="border-t border-line bg-white px-3 pb-3 pt-2">
            <div className="-mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t('as.chips')}>
              {chips.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => a.send(t(k))}
                  className="min-h-10 shrink-0 rounded-full border border-brand-500 bg-white px-3 text-sm font-semibold text-ink hover:bg-lavender"
                >
                  {t(k)}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="flex items-center gap-2">
              <label htmlFor={`${panelId}-input`} className="sr-only">
                {t('as.inputLabel')}
              </label>
              <input
                ref={inputRef}
                id={`${panelId}-input`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t('as.inputPh')}
                autoComplete="off"
                className="min-h-12 min-w-0 flex-1 rounded-full border border-line bg-canvas px-4 text-base text-ink placeholder:text-ink/60 focus-visible:border-brand-500"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label={t('as.send')}
                className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
              >
                <Send className="h-5 w-5" aria-hidden />
              </button>
            </form>
          </div>
        </section>
      )}
    </>
  );
}
