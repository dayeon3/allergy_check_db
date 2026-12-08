import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchSyncStatus,
  triggerFoodSync,
  triggerHospitalSync,
} from '../../api';
import type {
  AdminSyncStatusWithSql,
  SyncJobProgress,
} from '../../types';
import { SqlViewer } from '../SqlViewer';

interface AdminSyncTabProps {
  token: string;
  readOnly?: boolean;
}

function SyncProgressCard({
  title,
  job,
  readOnly = false,
  onTrigger,
}: {
  title: string;
  job: SyncJobProgress | null;
  readOnly?: boolean;
  onTrigger: () => void;
}) {
  const totalPages = job?.totalPages ?? 0;
  const currentPage = job?.currentPage ?? 0;
  const pct = totalPages > 0 ? Math.min(100, Math.round((currentPage / totalPages) * 100)) : 0;

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">{title}</h3>
          <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
            {job?.running
              ? `진행 중: ${currentPage} / ${totalPages || '?'} 페이지 (${pct}%)`
              : job?.finishedAt
                ? `최근 완료: ${new Date(job.finishedAt).toLocaleString('ko-KR')}`
                : '대기 중'}
          </p>
        </div>

        {readOnly ? (
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            읽기 전용 모드에서는 사용할 수 없어요
          </span>
        ) : (
          <button
            type="button"
            disabled={Boolean(job?.running)}
            onClick={onTrigger}
            className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 px-4 min-h-[44px] text-xs font-bold disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${job?.running ? 'animate-spin' : ''}`} aria-hidden="true" />
            {job?.running ? '동기화 중...' : '전체 동기화 시작'}
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="h-2.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
        {job && (job.totalCount > 0 || job.upsertedCount > 0 || job.processedCount > 0) && (
          <p className="text-xs text-neutral-500 tabular-nums">
            전체 {job.totalCount.toLocaleString('ko-KR')}건 · 처리{' '}
            {job.processedCount.toLocaleString('ko-KR')}건 · 적재(UPSERT){' '}
            {job.upsertedCount.toLocaleString('ko-KR')}건 · 제외{' '}
            {job.skippedCount.toLocaleString('ko-KR')}건 · 실패 페이지 {job.errors.length}건
          </p>
        )}
      </div>

      {job?.apiError && (
        <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 font-medium">
          API 오류: {job.apiError}
        </div>
      )}

      {job && job.errors.length > 0 && (
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-3 max-h-32 overflow-y-auto text-xs text-neutral-500 space-y-1">
          <p className="font-bold text-neutral-800 dark:text-neutral-200">
            재시도 후 건너뛴 페이지 기록
          </p>
          {job.errors.map((e) => (
            <p key={e.page} className="tabular-nums">
              {e.page}페이지: {e.message}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminSyncTab({ token, readOnly = false }: AdminSyncTabProps) {
  const [syncStatus, setSyncStatus] = useState<AdminSyncStatusWithSql | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const next = await fetchSyncStatus(token);
      setSyncStatus(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '동기화 상태를 불러오지 못했습니다.');
    }
  }, [token]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const isAnyRunning = Boolean(syncStatus?.foods.running || syncStatus?.hospitals.running);
  useEffect(() => {
    if (!isAnyRunning) return;
    const timer = setInterval(() => {
      void loadStatus();
    }, 1500);
    return () => clearInterval(timer);
  }, [isAnyRunning, loadStatus]);

  const handleTriggerFoodSync = async () => {
    setActionMessage(null);
    setError(null);
    try {
      const res = await triggerFoodSync(token);
      setSyncStatus((prev) => ({
        ...res.status,
        sqlQueries: prev?.sqlQueries,
      }));
      setActionMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : '식품 동기화 시작 실패');
    }
  };

  const handleTriggerHospitalSync = async () => {
    setActionMessage(null);
    setError(null);
    try {
      const res = await triggerHospitalSync(token);
      setSyncStatus((prev) => ({
        ...res.status,
        sqlQueries: prev?.sqlQueries,
      }));
      setActionMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : '응급실 동기화 시작 실패');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">데이터 동기화</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            권장 순서: 1) HACCP 식품 데이터 전체 동기화 → 2) 응급의료기관 전체 동기화
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadStatus();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 min-h-[40px] text-xs font-bold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          상태 새로고침
        </button>
      </div>

      {actionMessage && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {actionMessage}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SyncProgressCard
          title="1. HACCP 식품 데이터 (CertImgListServiceV3)"
          job={syncStatus?.foods ?? null}
          readOnly={readOnly}
          onTrigger={() => void handleTriggerFoodSync()}
        />
        <SyncProgressCard
          title="2. 응급의료기관 (ErmctInfoInqireService)"
          job={syncStatus?.hospitals ?? null}
          readOnly={readOnly}
          onTrigger={() => void handleTriggerHospitalSync()}
        />
      </div>

      <SqlViewer queries={syncStatus?.sqlQueries ?? []} />
    </div>
  );
}
