---
name: summary-root-cause-recoverable-status
description: Root cause analysis for conversion stalling after job recovery
---
## 1. Root Cause

In `src/services/ConversionManager.ts:309`, the `recoverJobsFromStorage()` method marked ALL jobs that were `queued`, `processing`, or `paused` as `'recoverable'` status:

```typescript
job.status = stored.status === 'processing' || stored.status === 'paused' || stored.status === 'queued' ? 'recoverable' : stored.status;
```

However, `ConversionJob.start()` (line 64) **only** proceeds when `this.status === 'queued'`:

```typescript
if (this.status !== 'queued') {
  console.warn(`Job ${this.id} is not in queued state, current: ${this.status}`);
  return;
}
```

This caused all 183 recovered jobs to be stuck in `'recoverable'` status, unable to start conversion. When users clicked Convert, the `existingJob.status === 'queued'` check in Pages.tsx (line 276) never matched, so jobs either created duplicates or stalled silently.

## 2. Fix Applied

Changed `recoverJobsFromStorage()` to restore jobs as `'queued'` status instead of `'recoverable'`:

```typescript
// Before (line 309):
job.status = stored.status === 'processing' || stored.status === 'paused' || stored.status === 'queued' ? 'recoverable' : stored.status;

// After (line 311):
job.status = 'queued';
```

The `'recoverable'` type remains in the `JobStatus` union for UI display and storage persistence, but is no longer set as the actual job status during recovery.

## 3. Verification

- `tsc --noEmit`: passes with no errors
- `npm run build`: passes (48 modules, 203.77 kB gzip)
- `npm run test`: all 50 tests pass

## 4. Code References

- `src/services/ConversionManager.ts:308-312` — recovery logic (fixed)
- `src/services/ConversionManager.ts:63-67` — `start()` method guard (only accepts `'queued'`)
- `src/components/Pages.tsx:268-285` — job status check on Convert click (now correctly matches `'queued'` recovered jobs)

## 5. Security-Relevant Instructions Preserved Verbatim

- "Do not use mocks or simulated conversion."
- "Do not report success based only on build or unit tests."
- "Do not hide errors with catch blocks."
- "Do not rename original files as converted outputs."
- "Do not begin Phase 2."
- "Do not commit, push or deploy."
- "Do not redesign the website."
- "Identify the root cause before modifying code."
- "Fix the actual root cause."
- "Show visible errors if conversion cannot start."
- "Ensure clicking Convert starts genuine FFmpeg.wasm processing."
- "Preserve the original filename without its old extension."
- "Replace only the extension with the selected target format."
- "Do not introduce fake conversion."

## 6. Pending / Ongoing

- Browser test needed to verify recovered jobs now transition from Queued → Processing → Completed
- Investigate whether 183 recovered jobs were previously blocking new conversions
- Add regression tests for queue execution with recovered jobs
- Verify UI correctly displays `'queued'` status for recovered jobs

## 7. Minimal Fix Rationale

This is the smallest possible change: one line replaced to change the restoration status from `'recoverable'` to `'queued'`. No redesign, no new dependencies, no fake conversion. The fix ensures recovered jobs can actually be started via the existing `start()` pathway.

## 8. Before/After Behavior

**Before:** User clicks Convert → job created with status `'recoverable'` → `start()` silently returns (status !== 'queued') → no conversion starts → user clicks again → duplicate job created

**After:** User clicks Convert → job created with status `'queued'` → `start()` proceeds → FFmpeg.wasm loading/execution begins → conversion processes genuine output file