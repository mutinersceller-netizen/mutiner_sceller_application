'use client';
import { ArrowRight, Brain, CheckCircle2, HelpCircle, Info, Lock, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/client/i18n';
import {
  DEFAULT_MEMORY,
  editMemory,
  loadMemory,
  onMemoryChange,
  removeMemory,
  setMemoryState,
  type MemoryItem,
} from '@/lib/client/memory';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Button, cardCls } from '../ui/primitives';

function useMemory() {
  const [items, setItems] = useState<MemoryItem[]>(DEFAULT_MEMORY);
  useEffect(() => {
    const sync = () => setItems(loadMemory());
    sync();
    return onMemoryChange(sync);
  }, []);
  return items;
}

function useInlineChoice() {
  const [inline, setInline] = useState<'ask' | 'remembered' | 'today'>('ask');
  useEffect(() => {
    const sync = () => {
      try {
        const c = localStorage.getItem('ms.memory.inline') ?? sessionStorage.getItem('ms.memory.inline');
        if (c === 'remembered' || c === 'today') setInline(c);
        else setInline('ask');
      } catch {
        /* storage unavailable */
      }
    };
    sync();
    return onMemoryChange(sync);
  }, []);
  return inline;
}

/** Compact transparent-learning card shown in the treasury view. */
export function LearningPrompt({ onOpenMemory }: { onOpenMemory: () => void }) {
  const { t } = useI18n();
  const inline = useInlineChoice();
  const choose = (c: 'remembered' | 'today') => {
    try {
      if (c === 'remembered') {
        localStorage.setItem('ms.memory.inline', c);
        setMemoryState('liquidity', 'fact');
      } else {
        sessionStorage.setItem('ms.memory.inline', c);
        window.dispatchEvent(new Event('ms-memory-changed'));
      }
    } catch {
      /* ignore */
    }
  };
  return (
    <section aria-label={t('mem.title')} className={`${cardCls} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6`}>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-ctl bg-lavender">
        <Brain className="h-5 w-5 text-brand-600" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-semibold">{t('mem.inline')}</p>
        <p className="flex items-center gap-1.5 text-sm text-ink/75">
          <Info className="h-4 w-4 shrink-0" aria-hidden />
          {t('mem.note')}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {inline === 'ask' ? (
          <>
            <Button onClick={() => choose('remembered')}>{t('mem.remember')}</Button>
            <Button variant="ghost" onClick={() => choose('today')}>
              {t('mem.today')}
            </Button>
          </>
        ) : (
          <p role="status" className="inline-flex items-center gap-1.5 rounded-full border border-success-line bg-success-bg px-3 py-1.5 text-sm font-semibold">
            <CheckCircle2 className="h-4 w-4 text-success-fg" aria-hidden />
            {inline === 'remembered' ? t('mem.saved') : t('mem.todayOnly')}
          </p>
        )}
        <Button variant="ghost" onClick={onOpenMemory} icon={<ArrowRight className="h-4 w-4" aria-hidden />}>
          {t('mem.open')}
        </Button>
      </div>
    </section>
  );
}

function Row({ item, onAsk }: { item: MemoryItem; onAsk: (id: string) => void }) {
  const { t, l, lang } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const text = item.custom ?? l(item.text);
  const [oq, cq] = lang === 'es' ? ['«', '»'] : ['“', '”'];

  if (editing) {
    return (
      <li className="flex flex-col gap-2 rounded-ctl border border-brand-500 p-3">
        <label className="sr-only" htmlFor={`mem-${item.id}`}>
          {t('mem.edit')}
        </label>
        <input
          id={`mem-${item.id}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={140}
          className="min-h-11 rounded-ctl border border-line bg-white px-3 text-base"
          autoFocus
        />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            onClick={() => {
              editMemory(item.id, draft);
              setEditing(false);
            }}
          >
            {t('pf.save')}
          </Button>
          <Button variant="ghost" onClick={() => setEditing(false)}>
            {t('confirm.cancel')}
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-2 border-b border-line py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <span className="flex items-start gap-2">
        {item.locked ? (
          <Lock className="mt-1 h-4 w-4 shrink-0 text-ink/60" aria-hidden />
        ) : item.state === 'fact' ? (
          <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
        ) : (
          <HelpCircle className="mt-1 h-4 w-4 shrink-0 text-ink/60" aria-hidden />
        )}
        <span className={item.state === 'hypothesis' ? 'italic' : ''}>
          {item.state === 'hypothesis' ? `${oq}${text}${cq}` : text}
          {item.locked && <span className="ml-2 text-xs font-semibold text-ink/70">{t('mem.system')}</span>}
        </span>
      </span>
      {!item.locked && (
        <div className="flex shrink-0 flex-wrap gap-1">
          {item.state === 'hypothesis' && (
            <Button variant="ghost" onClick={() => setMemoryState(item.id, 'fact')} icon={<CheckCircle2 className="h-4 w-4 text-brand-600" aria-hidden />}>
              {t('mem.confirm')}
            </Button>
          )}
          {item.state === 'fact' && (
            <Button variant="ghost" onClick={() => setMemoryState(item.id, 'hypothesis')} icon={<RotateCcw className="h-4 w-4" aria-hidden />}>
              {t('mem.revoke')}
            </Button>
          )}
          {item.state === 'discarded' ? (
            <Button variant="ghost" onClick={() => setMemoryState(item.id, 'hypothesis')} icon={<RotateCcw className="h-4 w-4" aria-hidden />}>
              {t('mem.restore')}
            </Button>
          ) : (
            <Button
              variant="ghost"
              onClick={() => {
                setDraft(text);
                setEditing(true);
              }}
              icon={<Pencil className="h-4 w-4" aria-hidden />}
            >
              {t('mem.edit')}
            </Button>
          )}
          {item.state === 'hypothesis' && (
            <Button variant="ghost" onClick={() => setMemoryState(item.id, 'discarded')} icon={<X className="h-4 w-4" aria-hidden />}>
              {t('mem.discard')}
            </Button>
          )}
          <Button variant="ghost" onClick={() => onAsk(item.id)} icon={<Trash2 className="h-4 w-4 text-danger-fg" aria-hidden />}>
            {t('pf.delete')}
          </Button>
        </div>
      )}
    </li>
  );
}

/** Full governed-memory manager (profile): confirm, edit, revoke, don't use, delete. */
export function MemoryManager() {
  const { t, l } = useI18n();
  const items = useMemory();
  const [ask, setAsk] = useState<string | null>(null);
  const facts = items.filter((i) => i.state === 'fact');
  const hyps = items.filter((i) => i.state === 'hypothesis');
  const gone = items.filter((i) => i.state === 'discarded');
  const target = items.find((i) => i.id === ask);

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-2xl text-ink/80">{t('mem.sub')}</p>
      <section aria-labelledby="mf" className={`${cardCls} p-5 sm:p-6`}>
        <h3 id="mf" className="flex items-center gap-2 font-bold">
          <CheckCircle2 className="h-5 w-5 text-brand-600" aria-hidden />
          {t('mem.facts')} <span className="text-ink/60">({facts.length})</span>
        </h3>
        <ul className="mt-2">{facts.length ? facts.map((i) => <Row key={i.id} item={i} onAsk={setAsk} />) : <li className="py-3 text-sm">{t('mem.none')}</li>}</ul>
      </section>
      <section aria-labelledby="mh" className={`${cardCls} p-5 sm:p-6`}>
        <h3 id="mh" className="flex items-center gap-2 font-bold">
          <HelpCircle className="h-5 w-5 text-ink/70" aria-hidden />
          {t('mem.hyp')} <span className="text-ink/60">({hyps.length})</span>
        </h3>
        <ul className="mt-2">{hyps.length ? hyps.map((i) => <Row key={i.id} item={i} onAsk={setAsk} />) : <li className="py-3 text-sm">{t('mem.none')}</li>}</ul>
      </section>
      {gone.length > 0 && (
        <details className={`${cardCls} p-5 sm:p-6`}>
          <summary className="cursor-pointer font-bold">
            {t('mem.discarded')} ({gone.length})
          </summary>
          <ul className="mt-2">{gone.map((i) => <Row key={i.id} item={i} onAsk={setAsk} />)}</ul>
        </details>
      )}
      <ConfirmDialog
        open={Boolean(target)}
        title={t('mem.deleteTitle')}
        body={<p>{t('mem.deleteBody', { text: target ? target.custom ?? l(target.text) : '' })}</p>}
        confirmLabel={t('pf.delete')}
        onClose={() => setAsk(null)}
        onConfirm={() => {
          if (ask) removeMemory(ask);
          setAsk(null);
        }}
      />
    </div>
  );
}
