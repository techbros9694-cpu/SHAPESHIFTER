/**
 * Global conversion queue panel.
 * Lists every tracked job with independent progress and per-file actions.
 */

import { useConversionManager } from '../services/ConversionManager';
import { formatFileSize } from '../utils/fileUtils';
import { JobActions, JobProgressBar, JobStatusBadge } from './JobControls';

export function JobQueuePanel() {
  const { allJobs, jobsByStatus, startAllQueued, isJobScheduled, clearCompleted, clearAll } =
    useConversionManager();

  if (allJobs.length === 0) {
    return null;
  }

  const processingCount = jobsByStatus.processing.length;
  const queuedCount = jobsByStatus.queued.length;
  const unscheduledQueuedCount = jobsByStatus.queued.filter(job => !isJobScheduled(job.id)).length;
  const pausedCount = jobsByStatus.paused.length;
  const completedCount = jobsByStatus.completed.length;
  const failedCount = jobsByStatus.failed.length + jobsByStatus.canceled.length;

  const handleClearAll = () => {
    if (
      window.confirm(
        'Cancel active conversions and clear all jobs? This also removes stored output files.'
      )
    ) {
      void clearAll();
    }
  };

  const handleDownloadAll = () => {
    const completed = allJobs.filter(job => job.status === 'completed' && job.storedBlob);
    completed.forEach((job, index) => {
      window.setTimeout(() => {
        if (!job.storedBlob) return;
        const url = URL.createObjectURL(job.storedBlob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = job.outputName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      }, index * 150);
    });
  };

  const summaryParts = [
    processingCount > 0 ? `${processingCount} converting` : null,
    queuedCount > 0 ? `${queuedCount} queued` : null,
    pausedCount > 0 ? `${pausedCount} paused` : null,
    completedCount > 0 ? `${completedCount} completed` : null,
    failedCount > 0 ? `${failedCount} failed` : null,
  ].filter(Boolean);

  return (
    <section className="mb-12" aria-labelledby="queue-heading">
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-neutral-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="queue-heading" className="text-lg font-semibold text-neutral-900">
              Conversion Queue
            </h2>
            <p className="mt-1 text-sm text-neutral-500">{summaryParts.join(' · ')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {unscheduledQueuedCount > 0 && (
              <button
                type="button"
                onClick={() => startAllQueued()}
                className="btn-primary px-3 py-1.5 text-xs"
              >
                Start Queue ({unscheduledQueuedCount})
              </button>
            )}
            {completedCount > 1 && (
              <button
                type="button"
                onClick={handleDownloadAll}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Download All ({completedCount})
              </button>
            )}
            {completedCount > 0 && (
              <button
                type="button"
                onClick={() => clearCompleted()}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Clear Completed
              </button>
            )}
            <button
              type="button"
              onClick={handleClearAll}
              className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
            >
              Clear All
            </button>
          </div>
        </div>

        <div className="divide-y divide-neutral-100">
          {allJobs.map(job => {
            const isActive = job.status === 'processing';
            const showProgress =
              isActive ||
              job.status === 'paused' ||
              job.status === 'completed' ||
              job.status === 'failed';
            return (
              <div key={job.id} className="px-6 py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className="truncate text-sm font-medium text-neutral-900"
                        title={job.file.name}
                      >
                        {job.file.name}
                      </p>
                      <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-neutral-600">
                        {job.targetFormat}
                      </span>
                      <JobStatusBadge status={job.status} />
                    </div>
                    <p className="mt-1 text-xs text-neutral-500">
                      {formatFileSize(job.file.size)} → {job.outputName}
                    </p>
                    {showProgress && (
                      <div className="mt-2 flex items-center gap-3">
                        <div className="max-w-md flex-1">
                          <JobProgressBar progress={job.progress} status={job.status} />
                        </div>
                        <span className="w-10 text-right text-xs font-medium text-neutral-600">
                          {job.progress}%
                        </span>
                      </div>
                    )}
                    {job.error && job.status === 'failed' && (
                      <p className="mt-2 text-xs text-red-600" role="alert">
                        {job.error}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0">
                    <JobActions job={job} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
