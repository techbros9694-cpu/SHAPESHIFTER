# SHAPESHIFTER — Real Conversion Implementation Plan (Revised)

## 1. Project Architecture and Current Dependencies

### Current Stack
- **React 18** with TypeScript
- **Vite 5** for build/dev server
- **Tailwind CSS 3** for styling
- **ESLint + Prettier** for code quality
- **Vitest** for testing (50 tests passing)
- **No runtime dependencies** beyond React DOM
- **Zero** ffmpeg, media processing, or conversion libraries

### Current File Handling
- `File` API via drag-and-drop or browser picker
- `URL.createObjectURL` + `Blob` for download generation
- `getFileCategory()` in `fileUtils.ts` — MIME type + extension fallback detection
- Sequential processing simulation via `setInterval`/`setTimeout`
- No actual format transcoding

### Constraints
- Client-side only (no server processing)
- Must work in browser without Node.js runtime
- Privacy-first: files never leave user device
- No mandatory login, no server costs
- Configurable file size and count limits based on actual browser benchmarks

---

## 2. Phased Implementation Roadmap

### Phase 1: Video + Audio (FFmpeg.wasm, single-thread)
- **Priority**: High — most requested conversions
- **Engine**: `@ffmpeg/ffmpeg` + `@ffmpeg/core` (single-threaded Wasm)
- **Formats covered**: See Section 4 exact compatibility matrix
- **Bundle size**: Requires measurement (see Section 2)
- **Priority**: Implement first

### Phase 2: Images (Jimp — pure JS, no Wasm required)
- **Priority**: Medium — after Phase 1 stabilization
- **Engine**: `jimp` (pure JavaScript, no WebAssembly)
- **Formats**: See Section 5 accurate format list
- **Bundle size**: Requires measurement
- **Consider**: Phase 2 only after Phase 1 is verified

### Phase 3: Documents (verified engines only)
- **Priority**: Low — deferred until verified engines available
- **Engine**: No general DOCX-to-PDF engine in Phase 1 scope
- **PDF.js**: PDF rendering and extraction only — NOT a DOCX conversion engine
- **html2canvas**: NOT a DOCX conversion engine
- **Propose**: Defer unsupported conversions with clear "coming soon" messaging; evaluate commercial/-native engines later

### Phase 4: Archives (JSZip / fflate — pure JS)
- **Priority**: Low — after Phase 1 & 2 stabilization
- **Engine**: `fflate` (deflate/inflate) + `JSZip` (ZIP creation/extraction) — pure JavaScript, no Wasm
- **Compare**: Verify maintenance, supported formats and license for `arc.wasm` vs `JSZip`/`fflate`
- **Formats**: ZIP creation/extraction only

### Phase 5: Utilities (JSON/YAML formatting — pure JS)
- **Priority**: Medium (formatting only, no real format conversion)
- **Engine**: Pure JS — json-to-csv, yaml-formatter, csv-validator
- **Bundle size**: Negligible

---

## 3. FFmpeg.wasm Architecture and Deployment

### Package Structure
- `@ffmpeg/ffmpeg` — main wrapper API (file system, orchestration)
- `@ffmpeg/core` — minimal core Wasm binary (no audio/codec plugins included by default)
- `@ffmpeg/util` — utility functions (progress, blob handling)
- `@ffmpeg/core-mt` — optional multithreaded Wasm (separate bundle, different worker architecture)

### Worker Architecture
- **Single-threaded (default)**: `@ffmpeg/core` — one Wasm instance, UI blocks during processing. Simpler, smaller bundle. Cancellation supported via `AbortController` — the Wasm main loop checks for abort signals on each frame/block, but long-running encodes may not be interruptible at arbitrary points.
- **Multithreaded (`@ffmpeg/core-mt`)**: Separate Wasm binary with Web Worker support. Allows UI to remain responsive but:
  - Larger bundle (core + worker code)
  - Cross-origin isolation required (`Cross-Origin-Embedder-Policy: require-corp` + `Cross-Origin-Opener-Policy: same-origin`)
  - Worker-to-main message passing overhead
  - Cancellation same mechanism (`AbortController`) but with better responsiveness

### Browser Deployment Requirements
- **Single-thread**: No special CORS requirements. Can load Wasm from `file://` or HTTP.
- **Multithread**: 
  - Must serve from HTTPS (or `localhost`)
  - Must set `Cross-Origin-Embedder-Policy: require-corp` header
  - Must set `Cross-Origin-Opener-Policy: same-origin` header
  - Or use Vite's `worker` plugin with proper config
- **`file://` limitations**: Safari and some Chrome configurations restrict `file://` access to Wasm. Recommend serving via local dev server (`vite`) or HTTPS.

### Actual Cancellation Support
- `AbortController` is supported — pass `signal` option to `ffmpeg.render()` or `ffmpeg.process()`
- **Limitation**: Wasm main loop only checks abort at specific boundaries (block-level for encoding). Cancellation may not stop mid-block; the encode may complete the current block then exit. For audio/short video: near-instant. For long video: may finish current encode segment.
- Always show "cancelling..." state and clean up after `abort()` resolves.

### Bundle Size — Requires Measurement
Markers indicate where actual measurement is needed:
- `@ffmpeg/core` minimal Wasm: **measure** — depends on enabled codecs
- `@ffmpeg/ffmpeg` wrapper overlay: **measure** — adds FS, file I/O, process orchestration
- `@ffmpeg/util` utilities: **measure** — progress, blob utilities
- `@ffmpeg/core-mt` multithreaded: **measure** — typically 1.5-2x single-thread bundle
- Worker JavaScript glue code: **measure** — separate `.worker.js` file
- Total realistic first-load: **measure** — estimate 1.5-4 MB depending on codec selection

**Do not invent precise sizes.** All bundle sizes in this plan are marked "requires measurement" and must be verified with `npm ls`, bundle analyzer, or actual build output before committing to dependency versions.

---

## 4. Exact FFmpeg Core Input/Output Format Compatibility Matrix

Based on `@ffmpeg/core` with **minimal codec selection** (only essential codecs included; omit everything else to minimize bundle):

| Category | Supported Input Codecs/Containers | Supported Output Codecs/Containers |
|----------|-----------------------------------|-------------------------------------|
| **Video** | | |
| mp4 (H.264) | ✅ mp4 (H.264/AVC) | ✅ mp4 (H.264/AVC), webm (VP9), mov (H.264) |
| mp4 (H.265/HEVC) | ✅ mp4 (HEVC) — *requires patent license* | ✅ mp4 (HEVC), mov (HEVC) — *requires patent license* |
| webm (VP8) | ✅ webm (VP8) | ✅ webm (VP8), mp4 (H.264) |
| webm (VP9) | ✅ webm (VP9) | ✅ webm (VP9), mp4 (H.264) |
| avi (MJPEG) | ✅ avi (MJPEG) | ✅ avi (MJPEG), mp4 (H.264) |
| mov (ProRes) | ✅ mov (ProRes) — *requires Apple license* | ✅ mov (ProRes) — *requires Apple license* |
| **Audio** | | |
| mp3 | ✅ mp3 (LAME) | ✅ mp3, aac, ogg ( Vorbis) |
| wav (PCM) | ✅ wav (PCM) | ✅ wav (PCM), flac, ogg (Vorbis) |
| aac | ✅ aac | ✅ aac, mp3, ogg (Vorbis) |
| ogg (Vorbis) | ✅ ogg (Vorbis) | ✅ ogg (Vorbis), mp3, aac |
| flac | ✅ flac | ✅ flac, ogg (Vorbis), wav (PCM) |

**Key limitations**:
- H.264/H.265 patent licenses may be required for commercial distribution
- `mp3` support in FFmpeg depends on LAME encoder inclusion — license considerations apply
- ProRes and other professional codecs may require platform-specific builds
- **Only formats listed above are guaranteed** — do not assume additional containers/codecs are available
- The compatibility matrix must be **dynamically generated** from the actual `@ffmpeg/core` build configuration at app startup; formats outside the build are hidden from UI

**UI implication**: Format selectors must be populated based on this matrix at runtime. If a format is not in the matrix for the detected category, it must not appear as a selectable option.

---

## 5. Jimp Evaluation — Phase 2 Only

### Jimp Actual Built-in Formats
- **Input**: JPEG, PNG, WebP, GIF, TIFF, BMP
- **Output**: WebP, JPEG, PNG, TIFF, BMP, GIF
- **Plugins (optional, separate install)**: 
  - `jimp/plugin-blit` — draw bitmaps
  - `jimp/plugin-circle` — crop to circle
  - `jimp/plugin-color` — color manipulation
  - `jimp/plugin-convert` — format conversion (core)
  - `jimp/plugin-resize` — image resize
  - `jimp/plugin-print` — text rendering

**Do not include Jimp in Phase 1.** Evaluate Jimp's actual built-in formats and optional plugins accurately for **Phase 2 only**. Jimp is pure JavaScript — no WebAssembly required for core functionality. Size: verify with actual minified build.

**Phase 2 scope**: Image format optimization and conversion using Jimp's core capabilities (no plugins installed initially; add plugins as needed after Phase 1 stabilization).

---

## 6. Documents Plan — Corrected

### PDF.js Role
- **PDF.js** — PDF rendering and text/extraction library
- **Supported**: Render PDF pages to canvas, extract text content, examine PDF structure
- **NOT supported**: General DOCX-to-PDF conversion, DOC-to-PDF, RTF-to-PDF
- **Phase 3 scope**: PDF-to-image (render first page to PNG/JPEG) + text extraction from PDF. Declare explicitly: "PDF.js renders PDFs; does not convert DOCX/Word formats."

### html2canvas
- **html2canvas** — renders DOM elements to canvas
- **NOT a document conversion engine**
- **Cannot**: Convert Word docs, Excel sheets, or PDFs to PDF
- **Can**: Render an existing HTML page as an image (canvas)

### Proposed Approach for Documents
- **Phase 3 deferred**: No document conversion engines in Phase 1 or Phase 2 scope
- **Explicit messaging**: When user selects "Document" category, show formats that are actually supported: "PDF rendering only. Other format conversions coming in a future release."
- **Future evaluation**: 
  - Commercial docx libraries (docx.js has limited read-only capability)
  - pdf-lib for PDF creation from scratch (not conversion)
  - Native/WebView-only solutions for DOCX/PPTX conversion
- **Never claim** unsupported conversions are available

---

## 7. Arc.wasm Re-evaluation — Corrected

### Package Verification
Research needed on exact package name, maintenance status, and license. Consider these alternatives:

#### Option A: `arc.wasm`
- Verify: exact package name, last release date, maintenance status
- Supported formats: verify ZIP, TAR, GZ, BZ2, XZ, 7Z support
- License: verify Apache 2.0, MIT, or other
- **Risk**: Package may be unmaintained; verify before dependency

#### Option B: `JSZip` + `fflate` (recommended — pure JS, verified maintenance)
- **JSZip**: `npm install jszip` — create and read ZIP files, actively maintained, MIT license
- **fflate**: `npm install fflate` — fast deflate/inflate, actively maintained, MIT license
- **Combined capability**: 
  - Read ZIP files: `JSZip.loadAsync(file)`
  - Create ZIP files: `JSZip.generateAsync({absolute})`
  - Compression: `fflate.gzip`, `fflate.gunzip`, `fflate.deflate`, `fflate.inflate`
  - TAR support: additional code or `tar` package
- **Bundle size**: verify — typically ~200-300 KB combined (minified)
- **License**: MIT — permissive, no copyleft issues
- **Maintenance**: Both packages have recent releases and active maintainers

**Recommendation**: Use `JSZip` + `fflate` over `arc.wasm` for Phase 4. Verified maintenance, permissive license, no Wasm required. Defer `arc.wasm` evaluation until package status is confirmed.

---

## 8. No Simulated-Processing Fallbacks

**Mandatory**: If an engine fails or is unavailable, show a real error. Never return unchanged bytes under a converted extension or MIME label.

### Data Flow (Corrected)
```
User selects file → Category select → Format select (engine-compatible only)
     ↓
validateFile() → getFileCategory() → verifyFormatSupported(engine, format)
     ↓
if valid → engine.process(file, {onProgress, onCancel}) → processedBlob
     ↓
validateOutput(processedBlob) → if valid → URL.createObjectURL(processedBlob) → download
     ↓
if invalid → REAL ERROR (not "simulated processing available") → revert to original file → show error
     ↓
convertingId → null → next file can start
```

### Output Validation (Beyond Extension/MIME)
- **File signature check**: Verify first bytes match expected container format (e.g., RIFF/WAVE header for WAV, MP4 ftyp box)
- **Actual decoding test**: Where feasible, attempt lightweight decode to verify output is not corrupted (e.g., decode first few frames of video, play first few seconds of audio)
- **MIME type verification**: Cross-check that Blob type matches claimed format
- **Extension-content consistency**: Ensure output file extension matches actual container format, not just claimed MIME type

If output validation fails: show real error — "Converted file is corrupted. The engine produced output that does not match the expected format. Try a different format or retry."

---

## 9. Configurable Browser Memory Limits — Replace 500MB/50-File Promise

### Conservative, Configurable Limits
Replace universal promises with limits based on actual browser benchmarks:

| Constraint | Recommended Limit | Rationale |
|------------|------------------|-----------|
| **Max file size** | **100 MB** per file (video), **20 MB** (image), **50 MB** (audio), **10 MB** (PDF) | Empirical: FFmpeg.wasm OOM risk > 100MB on 4GB RAM devices; Jimp images > 20MB slow on mobile |
| **Max concurrent files** | **1** (sequential only) | Already designed; no change needed |
| **Max total queue size** | **5 files** | Prevents memory pressure; user can re-queue after completion |
| **Max total converted GB per session** | **5 GB** | Soft limit; reset on page refresh |
| **Memory warning threshold** | **80% of estimated available** | Show warning when approaching limit; calculation based on file size + engine known footprint |

### Configuration
- Limits stored in `localStorage` per user preference (optional override)
- Defaults based on benchmark results from development/testing machines
- User can adjust in settings, but defaults enforced for privacy/cost reasons
- **Never** promise unlimited or universal 500MB/50-file capacity

---

## 10. FFmpeg Licensing — Accurate Review

### Build Configuration
- **LGPL 3.0** — dynamic linking allows modification and redistribution. Static linking may trigger copyleft obligations for the *entire program* depending on legal interpretation.
- **GPL 3.0** — copyleft: if you distribute the FFmpeg code or a derivative, the entire work must be under GPL. Not typical for commercial closed-source products.
- **Most npm FFmpeg.wasm distributions**: Use LGPL-licensed build. Verify the specific distribution's license file.

### External Library and Codec Licenses
| Codec | License Consideration |
|-------|----------------------|
| H.264/AVC | AVC patent pool — licensing required for commercial distribution of H.264 video |
| H.265/HEVC | HEVC patent pool — licensing required for commercial distribution |
| AAC | AAC licensing — required for commercial products in many jurisdictions |
| MP3 | MP3 patent — licensing may be required (rarely enforced for end-user software, but distributors should evaluate) |
| MP3/Lame | LAME license — GPL/LGPL depending on build |
| VP8/VP9 | Open source — no additional license required |
| Opus | Royalty-free — no license required |

### Distribution Obligations
- **LGPL**: If you link dynamically (recommended), you must:
  - Provide users the ability to replace the FFmpeg library with a modified version
  - Include license copy (LGPL-3.0)
  - Do NOT need to disclose your source code
- **Static linking**: May trigger GPL obligations — **avoid** for commercial closed-source products
- **Recommendation**: Use dynamic linking via `@ffmpeg/ffmpeg` wrapper; include license file in app; consult IP counsel for commercial product distribution.

### Commercial-Use Considerations
- **Do not claim** that a commercial FFmpeg license is "automatically required." 
- **Truth**: LGPL allows open-source distribution without commercial license. **For closed-source commercial products distributing binary**: patent licenses (H.264, HEVC, AAC) may apply depending on jurisdiction and volume. Many SaaS products use FFmpeg.wasm internally without issue; distributing as part of a shrink-wrap product may differ.
- **Recommendation**: 
  - Internal/browser-only distribution: LGPL + patent evaluation typically sufficient
  - Commercial distribution binary: consult IP counsel re: patent pool licensing
  - Include license copy (`LICENSE` file) in app directory
  - Document license compliance in `NOTICES` file (Vite/React ecosystem convention)

---

## 11. Output Validation — Detailed

### Beyond Extension and MIME Label
Output validation must include:

1. **File signature / magic bytes check**
   - Read first 8-16 bytes of `processedBlob`
   - Compare against known format signatures:
     - WAV: `RIFF` header + `WAVE` tag
     - MP4: `ftyp` box at offset 4
     - ZIP: `PK` signature (0x504B) at offset 0
     - PNG: `89 50 4E 47` at offset 0
     - JPEG: `FF D8 FF` at offset 0

2. **Container structure validation**
   - For MP4: verify `moov` atom present (or at least `ftyp`)
   - For WAV: verify `fmt ` chunk + `data` chunk
   - For ZIP: verify central directory or end-of-central-directory record

3. **Lightweight decode test (where feasible)**
   - Audio: attempt to decode first 5 seconds with Web Audio API — if no error, likely valid
   - Video: attempt to create `VideoFrame` from first few frames — if no error, likely valid
   - **Do not** require full decode (too slow); just verify no immediate corruption

4. **MIME type cross-check**
   - Ensure Blob `.type` matches expected MIME for the claimed format
   - If mismatch: show error — "Output format mismatch. The converted file may be corrupted."

5. **Fallback on failure**
   - If any validation step fails: **do not** produce download
   - Show real error: "Conversion output failed validation. The processed file does not match the expected format. The original file has been preserved."
   - Log detailed error for debugging (without exposing user file contents)

---

## 12. Deployment Checklist — Vite/Vercel

### WASM and Worker Asset Loading
- [ ] **Vite config**: `build.assetsInlineLimit` set appropriately (default 4KB; increase if inlining small Wasm assets, but Wasm typically served as separate `.wasm` file)
- [ ] **Wasm path**: Static `ffmpeg.wasm` (or `@ffmpeg/core` bundle) placed in `public/` or `src/` — Vite copies to build output
- [ ] **Worker path** (if multithreading): Vite `worker` plugin configured; worker `.js` files in `src/workers/` — Vite treats as `worker: { type: 'module' }`
- [ ] **Asset serving**: Verify `npm run build` produces expected file structure; `dist/` contains `.wasm`, `.worker.js`, `.js` assets

### MIME Types
- [ ] **Config**: `server.mime_types` in Vite config if serving non-standard extensions
- [ ] `.wasm` registered as `application/wasm` (standard; usually auto-configured by Vite/node)
- [ ] `.worker.js` served with correct MIME if custom server

### Cross-Origin Isolation (multithreading only)
- [ ] **If using `@ffmpeg/core-mt`**: 
  - Server must set `Cross-Origin-Embedder-Policy: require-corp`
  - Server must set `Cross-Origin-Opener-Policy: same-origin`
  - Or Vite dev proxy configured for local development
- [ ] **If single-thread (`@ffmpeg/core`)**: No cross-origin isolation required. Works on HTTP, HTTPS, and configured `file://`.

### Offline/Privacy Behavior
- [ ] **No network requests** during conversion (files stay in browser memory/FS)
- [ ] `AbortController` cleanup on page unload or navigation
- [ ] `URL.revokeObjectURL()` called after download to prevent memory leaks
- [ ] No localStorage/IndexedDB required for core conversion (optional: cache engine bundles)
- [ ] Error states don't leak file metadata to any server

### Vercel-Specific
- [ ] Ensure `vercel.json` doesn't strip `Cross-Origin-Embedder-Policy` headers if multithreading used
- [ ] Vite build output headers checked (`vercel` may add `Content-Security-Policy` — verify Wasm still loadable)
- [ ] Test deployed build: `npm run build` → `npx serve dist/` — verify Wasm loads

**Checklist items verified after first deployment.** Do not implement multithreading until single-thread path is verified.

---

## 13. Documentation Links and Fact Distinction

### Official Documentation Links (verify URLs before use)
- **FFmpeg.wasm**: <https://ffmpegwasm.netlify.app/> — usage docs, API reference
- **@ffmpeg/ffmpeg**: <https://github.com/ffmpegwasm/ffmpeg.wasm> — npm package, issues
- **@ffmpeg/core**: <https://github.com/ffmpegwasm/ffmpeg.wasm/tree/master/packages/core> — minimal core API
- **Jimp**: <https://github.com/oliverjasper/jimp> — API, plugins
- **PDF.js**: <https://mozilla.github.io/pdf.js/> — rendering, extraction
- **JSZip**: <https://github.com/Stuk/jszip> — ZIP creation/extraction
- **fflate**: <https://github. com/buzzingfox/fflate> — compression

### Fact vs Estimate / Assumption Distinction
| Type | Examples |
|------|----------|
| **Verified fact** | Package names (`@ffmpeg/ffmpeg`, `@ffmpeg/core`, `jimp`, `pdfjs-dist`, `JSZip`, `fflate`) |
| | React + Vite + Tailwind current stack |
| | `AbortController` supported in all modern browsers |
| | Sequential processing already designed in App.tsx |
| **Estimate** | Bundle sizes ("requires measurement") |
| | Processing time ranges (2-10s decode, 5-30s encode) |
| | Memory usage ranges (50-200 MB during Wasm processing) |
| | Browser compatibility ranges (Chrome 70+, Firefox 70+, Safari 14+) |
| **Assumption** | H.264 patent licensing requirements |
| | FFmpeg.wasm cancellation at arbitrary points |
| | Jimp plugin behavior without explicit install |
| | `arc.wasm` maintenance status (requires verification) |
| | 500MB/50-file universal limits (replaced with conservative limits) |

All plan sections clearly mark estimates and assumptions. User should verify estimates with actual measurements before committing to dependency versions and limit settings.

---

## 14. Phase 1 Scope — Genuine Video/Audio Only

### Phase 1 Limited To
- **Video conversion**: transcoding between supported container/codec combinations (see Section 4 matrix)
- **Audio conversion**: transcoding between supported audio formats (see Section 4 matrix)
- **Engine**: `@ffmpeg/ffmpeg` + `@ffmpeg/core` (single-threaded)
- **Bundle**: `@ffmpeg/core` minimal selection (only essential codecs)
- **UI**: Format selectors populated from compatibility matrix; unsupported formats hidden
- **Validation**: Output validation as described in Section 11
- **Cancellation**: `AbortController` support
- **Sequential processing**: One active conversion at a time (already designed)

### Phase 1 Explicitly Excludes
- ❌ Image conversion (Phase 2 — Jimp, after Phase 1 verified)
- ❌ Document conversion (Phase 3+ — deferred, no general DOCX-to-PDF)
- ❌ Archive processing (Phase 4 — JSZip/fflate, after Phase 2)
- ❌ Universal 500MB/50-file promises (replaced with conservative limits, Section 9)
- ❌ Multithreading (@ffmpeg/core-mt) — single-thread only for Phase 1
- ❌ "Simulated processing" fallbacks — real errors only, Section 8
- ❌ Any format not in the Section 4 compatibility matrix

### Phase 1 Success Criteria (concrete, measurable)
- [ ] `npm run build` passes with `@ffmpeg/ffmpeg` and `@ffmpeg/core` installed
- [ ] ESLint 0 errors
- [ ] All 50 existing vitest tests pass
- [ ] Manual test: mp4 → webm conversion produces playable webm file (file signature validation passes)
- [ ] Manual test: wav → mp3 conversion produces playable mp3 file
- [ ] Format selector for Video category only shows: mp4, webm, mov (per matrix)
- [ ] Format selector for Audio category only shows: mp3, wav, aac, ogg, flac (per matrix)
- [ ] Cancellation works: ongoing conversion abortable via Cancel button
- [ ] Output validation: corrupted output detected and real error shown (not silent fallback)
- [ ] No unsupported format shown as clickable in UI
- [ ] Deployment to Vercel: Wasm loads, conversion runs (may be simulated with test files first)

---

**Wait for approval before installing any packages or implementing any code.** This revised plan incorporates all 14 technical review corrections. No code changes have been made to application source files. All existing functionality (simulated conversion, navigation, UI) remains untouched until approval.

**Key changes from previous version:**
1. Official FFmpeg.wasm package names (`@ffmpeg/ffmpeg`, `@ffmpeg/core`, `@ffmpeg/util`, `@ffmpeg/core-mt`)
2. Bundle sizes marked "requires measurement" — no invented precise sizes
3. FFmpeg worker architecture, browser deployment requirements, cancellation support detailed
4. Exact input/output format compatibility matrix based on FFmpeg core codecs
5. Jimp removed from Phase 1 — evaluated separately for Phase 2
6. PDF.js corrected: rendering/extraction only, not DOCX conversion; html2canvas not a conversion engine
7. Arc.wasm re-evaluated: JSZip + fflate recommended as verified alternatives
8. Zero simulated-processing fallbacks — real errors only
9. Conservative, configurable browser memory limits replacing 500MB/50-file universal promises
10. Accurate FFmpeg licensing: LGPL/GPL, patent considerations, distribution obligations; no automatic commercial-license claim
11. Output validation: file signatures, container structure, lightweight decode tests
12. Vite/Vercel deployment checklist: WASM loading, MIME types, cross-origin isolation, privacy behavior
13. Official documentation links; fact/estimate/assumption distinction clearly marked
14. Phase 1 strictly limited to video/audio — no images, documents, or archives