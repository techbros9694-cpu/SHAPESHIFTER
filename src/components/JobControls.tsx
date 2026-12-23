/**
 * Shared per-job UI controls: status badge, progress bar, actions and download link.
 */

import { ConversionJob, ConversionManager, JobStatus } from '../services/ConversionManager';

const manager = ConversionManager.getInstance();

const statusLabels: Record<JobStatus, string> = {
  queued: 'Queued',
  processing: 'Processing',
  paused: 'Paused',
  completed: 'Completed',
  failed: 'Failed',
  canceled: 'Canceled',
  recoverable: 'Queued',
};

const statusBadgeClasses: Record<JobStatus, string> = {
  queued: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  processing: 'bg-blue-50 text-blue-700 border-blue-200',
  paused: 'bg-amber-50 text-amber-800 border-amber-200',
  completed: 'bg-green-50 text-green-700 border-green-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  canceled: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  recoverable: 'bg-neutral-100 text-neutral-700 border-neutral-200',
};

const progressClasses: Record<JobStatus, string> = {
  queued: 'bg-neutral-300',
  processing: 'bg-primary-500',
  paused: 'bg-amber-500',
  completed: 'bg-green-600',
  failed: 'bg-red-500',
  canceled: 'bg-neutral-400',
  recoverable: 'bg-neutral-300',
};

const buttonBase =
  'px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const buttonNeutral = `${buttonBase} border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50`;
const buttonPrimary = `${buttonBase} border-primary-600 bg-primary-600 text-white hover:bg-primary-700`;
const buttonWarning = `${buttonBase} border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100`;
const buttonDanger = `${buttonBase} border-red-200 bg-red-50 text-red-700 hover:bg-red-100`;
const buttonSuccess = `${buttonBase} border-green-600 bg-green-600 text-white hover:bg-green-700`;

export function JobStatusBadge({ status }: { status: JobStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClasses[status]}`}
    >
      {statusLabels[status]}
    </span>
  );
}

export function JobProgressBar({ progress, status }: { progress: number; status: JobStatus }) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-neutral-200"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={`Conversion progress ${clamped}%`}
    >
      <div
        className={`h-full rounded-full ${progressClasses[status]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function DownloadButton({ job }: { job: ConversionJob }) {
  const url = job.getDownloadUrl();
  if (!url) return null;

  const fileName = job.getOutputFileName();

  return (
    <a
      href={url}
      download={fileName}
      className={`${buttonSuccess} inline-flex items-center gap-1.5 no-underline`}
      title={`Download ${fileName}`}
    >
      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
        />
      </svg>
      Download
    </a>
  );
}

/**
 * Action buttons for a single conversion job. The parent is expected to be
 * subscribed to ConversionManager so status changes re-render the controls.
 */
export function JobActions({ job, onRemove }: { job: ConversionJob; onRemove?: () => void }) {
  const remove = () => {
    if (onRemove) {
      onRemove();
    } else {
      void manager.removeJob(job.id);
    }
  };

  switch (job.status) {
    case 'processing':
      return (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void manager.pauseJob(job.id)}
            className={buttonWarning}
            title="Pause conversion"
          >
            Pause
          </button>
          <button
            type="button"
            onClick={() => void manager.cancelJob(job.id)}
            className={buttonDanger}
            title="Cancel conversion"
          >
            Cancel
          </button>
        </div>
      );

    case 'queued': {
      const scheduled = manager.isJobScheduled(job.id);
      return (
        <div className="flex flex-wrap items-center gap-2">
          {!scheduled && (
            <button
              type="button"
              onClick={() => {
                void manager.startJob(job.id);
              }}
              className={buttonPrimary}
              title="Start conversion"
            >
              Start
            </button>
          )}
          <button
            type="button"
            onClick={() => void manager.pauseJob(job.id)}
            className={buttonWarning}
            title="Pause before conversion starts"
          >
            Pause
          </button>
          <button
            type="button"
            onClick={() => void manager.cancelJob(job.id)}
            className={buttonDanger}
            title="Cancel conversion"
          >
            Cancel
          </button>
        </div>
      );
    }

    case 'paused':
      return (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void manager.resumeJob(job.id)}
            className={buttonSuccess}
            title="Resume conversion"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={() => void manager.cancelJob(job.id)}
            className={buttonDanger}
            title="Cancel conversion"
          >
            Cancel
          </button>
        </div>
      );

    case 'completed':
      return (
        <div className="flex flex-wrap items-center gap-2">
          <DownloadButton job={job} />
          <button
            type="button"
            onClick={remove}
            className={buttonNeutral}
            title="Remove job from queue"
          >
            Remove
          </button>
        </div>
      );

    case 'failed':
    case 'canceled':
      return (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void manager.retryJob(job.id)}
            className={buttonPrimary}
            title="Retry conversion"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={remove}
            className={buttonNeutral}
            title="Remove job from queue"
          >
            Remove
          </button>
        </div>
      );

    default:
      return null;
  }
}
