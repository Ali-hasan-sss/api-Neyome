'use client';

import { PageHeader } from '@/components/page-header';
import { useAdminFetch } from '@/hooks/use-admin-fetch';
import { useCrudActions } from '@/hooks/use-crud-actions';
import { useI18n } from '@/hooks/use-i18n';

type ChatReport = {
  id: string;
  reporterId: string;
  reporterName: string | null;
  reportedUserId: string;
  reportedUserName: string | null;
  messageId: string | null;
  messageBody: string | null;
  reason: string;
  status: 'pending' | 'reviewed' | 'dismissed' | string;
  createdAt: string;
};

const STATUS_CLASS: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  reviewed: 'bg-emerald-100 text-emerald-800',
  dismissed: 'bg-slate-200 text-slate-600',
};

export default function ChatReportsPage() {
  const { t } = useI18n();
  const { data, loading, error, reload } = useAdminFetch<ChatReport[]>('/admin/chat/reports');
  const { saving, error: actionError, update } = useCrudActions();

  async function setStatus(report: ChatReport, status: 'reviewed' | 'dismissed') {
    const ok = await update(`/admin/chat/reports/${report.id}`, { status });
    if (ok) reload();
  }

  return (
    <div>
      <PageHeader title={t('chatReports.title')} description={t('chatReports.desc')} />

      {loading && <p className="text-slate-500">{t('common.loading')}</p>}
      {error && <p className="text-red-600">{error}</p>}
      {actionError && <p className="mb-3 text-red-600">{actionError}</p>}

      {data && data.length === 0 && <p className="text-slate-500">{t('chatReports.empty')}</p>}

      {data && data.length > 0 && (
        <div className="space-y-3">
          {data.map((report) => (
            <article
              key={report.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1 text-sm">
                  <p>
                    <span className="text-slate-500">{t('chatReports.reporter')}: </span>
                    <span className="font-medium">{report.reporterName || report.reporterId}</span>
                  </p>
                  <p>
                    <span className="text-slate-500">{t('chatReports.reported')}: </span>
                    <span className="font-medium">{report.reportedUserName || report.reportedUserId}</span>
                  </p>
                  <p className="text-slate-700">
                    <span className="text-slate-500">{t('chatReports.reason')}: </span>
                    {report.reason}
                  </p>
                  <p className="text-slate-700">
                    <span className="text-slate-500">{t('chatReports.message')}: </span>
                    {report.messageBody || t('chatReports.noMessage')}
                  </p>
                  <p className="text-xs text-slate-400">
                    {new Date(report.createdAt).toLocaleString()}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_CLASS[report.status] ?? STATUS_CLASS.pending}`}>
                  {t(`chatReports.${report.status}`)}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                  disabled={saving || report.status === 'reviewed'}
                  onClick={() => setStatus(report, 'reviewed')}
                >
                  {t('chatReports.markReviewed')}
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 disabled:opacity-50"
                  disabled={saving || report.status === 'dismissed'}
                  onClick={() => setStatus(report, 'dismissed')}
                >
                  {t('chatReports.dismiss')}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
