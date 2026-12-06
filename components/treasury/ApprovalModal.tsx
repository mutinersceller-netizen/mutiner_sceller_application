'use client';
import { ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ApiError, streamSteps } from '@/lib/client/api';
import { useI18n } from '@/lib/client/i18n';
import type { L10n, Proposal } from '@/lib/types';
import { Modal } from '../ui/Modal';
import { Button, ErrorNotice } from '../ui/primitives';
import { applyStep, initSteps, Steps, type StepState } from '../ui/Steps';

/** Safety confirmation → real execution with animated, step-by-step progress. Never retries on its own. */
export function ApprovalModal({
  open,
  onClose,
  title,
  body,
  proposalId,
  stepIds,
  onDone,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  body: ReactNode;
  proposalId: string;
  stepIds: string[];
  onDone: (p: Proposal) => void;
  onError?: (message: L10n, detail?: string) => void;
}) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<'confirm' | 'running' | 'done' | 'error'>('confirm');
  const [steps, setSteps] = useState<StepState[]>(initSteps(stepIds));
  const [err, setErr] = useState<{ message: L10n; detail?: string } | null>(null);

  const close = () => {
    if (phase === 'running') return;
    setPhase('confirm');
    setSteps(initSteps(stepIds));
    setErr(null);
    onClose();
  };

  const run = async () => {
    setPhase('running');
    setSteps(initSteps(stepIds));
    setErr(null);
    try {
      const p = await streamSteps<Proposal>(`/api/proposals/${proposalId}/approve`, {}, (e) => {
        if (e.type === 'step') setSteps((s) => applyStep(s, e));
      });
      setPhase('done');
      onDone(p);
    } catch (e) {
      const a = e as ApiError;
      setErr({ message: a.msg, detail: a.detail });
      setSteps((s) => s.map((x) => (x.status === 'running' ? { ...x, status: 'error' } : x)));
      setPhase('error');
      onError?.(a.msg, a.detail);
    }
  };

  return (
    <Modal open={open} onClose={close} title={title} locked={phase === 'running'}>
      {phase === 'confirm' ? (
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-3 rounded-card bg-lavender p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden />
            <div className="flex min-w-0 flex-col gap-2">{body}</div>
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="ghost" onClick={close}>
              {t('confirm.cancel')}
            </Button>
            <Button variant="primary" onClick={run}>
              {t('confirm.go')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <Steps steps={steps} />
          {phase === 'error' && err && <ErrorNotice message={err.message} detail={err.detail} />}
          {phase !== 'running' && (
            <div className="flex justify-end">
              <Button variant={phase === 'done' ? 'primary' : 'secondary'} onClick={close}>
                {t('confirm.close')}
              </Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
