'use client';
import { AlertCircle, Bot, CheckCircle2, Cpu, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import { useI18n } from '@/lib/client/i18n';
import type { AgentRole, Proposal } from '@/lib/types';
import { Drawer } from '../ui/Drawer';
import { Skeleton } from '../ui/primitives';

interface AgentRes {
  role: AgentRole;
  name: string;
  resolved: boolean;
  description: string | null;
}

/** Side drawer: the real output of the 4 agents, their live ENS identity and every rule evaluated. */
export function AnalysisDrawer({ proposal, open, onClose }: { proposal: Proposal; open: boolean; onClose: () => void }) {
  const { t, l } = useI18n();
  const [ens, setEns] = useState<AgentRes[] | null>(null);
  const [ensFailed, setEnsFailed] = useState(false);
  const orch = proposal.agents.find((a) => a.role === 'orchestrator')?.ens ?? 'orchestrator';

  useEffect(() => {
    if (!open) return;
    setEnsFailed(false);
    api<AgentRes[]>('/api/agents')
      .then(setEns)
      .catch(() => setEnsFailed(true));
  }, [open]);

  return (
    <Drawer open={open} onClose={onClose} title={t('an.title')} subtitle={t('an.sub', { orch })} closeLabel={t('an.close')} backLabel={t('nav.back')}>
      <ul className="flex flex-col gap-3">
        {proposal.agents.map((a) => {
          const live = ens?.find((e) => e.role === a.role);
          const isOrch = a.role === 'orchestrator';
          return (
            <li key={a.role} className={`rounded-card border p-4 ${isOrch ? 'border-brand-500 bg-lavender' : 'border-line bg-white'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 font-mono text-sm font-semibold">
                  <Bot className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  <span className="break-all">{a.ens}</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-sm font-bold ${
                    a.verdict === 'OK' ? 'border-success-line bg-success-bg' : 'border-danger-line bg-danger-bg'
                  }`}
                >
                  {a.verdict === 'OK' ? (
                    <CheckCircle2 className="h-4 w-4 text-success-fg" aria-hidden />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-danger-fg" aria-hidden />
                  )}
                  {a.verdict === 'OK' ? 'OK' : 'Veto'}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-ink/75">
                <span className="inline-flex items-center gap-1">
                  <Cpu className="h-3.5 w-3.5" aria-hidden />
                  {a.source === 'llm' ? t('an.sourceLlm') : t('an.sourceRules')}
                </span>
                {!ens && !ensFailed ? (
                  <Skeleton className="h-4 w-32" />
                ) : (
                  <span className="inline-flex items-center gap-1">
                    {live?.resolved ? (
                      <ShieldCheck className="h-3.5 w-3.5 text-success-fg" aria-hidden />
                    ) : (
                      <X className="h-3.5 w-3.5 text-danger-fg" aria-hidden />
                    )}
                    {live?.resolved ? t('an.ensLive') : t('an.ensMissing')}
                  </span>
                )}
              </div>
              <p className="mt-2 text-[15px] leading-relaxed">{l(a.reasoning)}</p>
            </li>
          );
        })}
      </ul>

      <section aria-labelledby="rules-h" className="rounded-card border border-line p-4">
        <h3 id="rules-h" className="mb-3 font-bold">
          {t('an.rules')}
        </h3>
        <ul className="flex flex-col gap-2">
          {proposal.rules.map((r) => (
            <li key={r.id} className="flex items-start gap-2 text-[15px]">
              {r.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-fg" aria-label="✓" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger-fg" aria-label="✗" />
              )}
              <span>
                <span className="font-bold">{r.id}</span> {l(r.text)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <p className="break-all font-mono text-xs text-ink/75">
        {t('an.fingerprint')}: {proposal.id} · sha256 {proposal.hash}
      </p>
    </Drawer>
  );
}
