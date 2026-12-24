/**
 * Audio-Master Guided Tour Engine (Uni+ Three-Clock Contract).
 * - Decoupled states: IDLE -> LOADING -> READY -> PLAYING -> PAUSED / BUFFERING / SEEKING -> COMPLETED / ERROR
 * - fetch() -> URL.createObjectURL(blob) cache avoids Range-less HTTP 200 seek stalls
 * - Full tourAudioMeta tuple check ({ chapterIdx, lang, src }) with AbortController cancellation
 * - loadedmetadata seek guard prevents 0:00 flash on cross-chapter jumps
 * - Graceful autoplay-blocked fallback to monotonic performance.now() timer (zero console errors)
 */
export const AUDIO_STATES = Object.freeze({
  IDLE: 'IDLE',
  LOADING: 'LOADING',
  READY: 'READY',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  BUFFERING: 'BUFFERING',
  SEEKING: 'SEEKING',
  COMPLETED: 'COMPLETED',
  ERROR: 'ERROR',
});

export class TourAudioMaster {
  constructor({ onStateChange, onEnded, onTimeUpdate } = {}) {
    this.onStateChange = typeof onStateChange === 'function' ? onStateChange : () => {};
    this.onEnded = typeof onEnded === 'function' ? onEnded : () => {};
    this.onTimeUpdate = typeof onTimeUpdate === 'function' ? onTimeUpdate : () => {};

    this.state = AUDIO_STATES.IDLE;
    this.meta = null; // { chapterIdx, lang, src, durationHint }
    this.muted = false;
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.playsInline = true;

    this.blobCache = new Map(); // src -> blobUrl
    this.inflightFetches = new Map(); // src -> Promise<blobUrl>
    this.abortCtrl = null;
    this.loadSeq = 0;
    this._pendingSeekHandler = null;

    // Autoplay / offline monotonic clock fallback
    this.fallbackActive = false;
    this.fallbackPlaying = false;
    this.fallbackPosSec = 0;
    this.fallbackAnchorMs = performance.now();

    this._bindAudioEvents();
  }

  _bindAudioEvents() {
    const a = this.audio;
    a.addEventListener('waiting', () => {
      if (this.state === AUDIO_STATES.PLAYING) this._setState(AUDIO_STATES.BUFFERING);
    });
    a.addEventListener('playing', () => {
      if (!this.fallbackActive && this.meta) this._setState(AUDIO_STATES.PLAYING);
    });
    a.addEventListener('canplay', () => {
      if (this.state === AUDIO_STATES.LOADING || this.state === AUDIO_STATES.BUFFERING) {
        this._setState(a.paused ? AUDIO_STATES.READY : AUDIO_STATES.PLAYING);
      }
    });
    a.addEventListener('timeupdate', () => {
      if (!this.fallbackActive && this.meta) this.onTimeUpdate(this.getSnapshot());
    });
    a.addEventListener('seeked', () => {
      if (!this.fallbackActive && this.meta) this.onTimeUpdate(this.getSnapshot());
    });
    a.addEventListener('ended', () => {
      if (!this.fallbackActive && this.meta) {
        this._setState(AUDIO_STATES.COMPLETED);
        this.onEnded(this.meta);
      }
    });
    a.addEventListener('error', () => {
      if (this.meta && !this.fallbackActive && this.audio.src) {
        this._engageFallback(true);
      }
    });
  }

  _setState(next) {
    if (this.state === next) return;
    this.state = next;
    this.onStateChange(next, this.getSnapshot());
  }

  _engageFallback(playNow) {
    this.fallbackActive = true;
    this.fallbackPlaying = Boolean(playNow);
    this.fallbackAnchorMs = performance.now();
    this._setState(playNow ? AUDIO_STATES.PLAYING : AUDIO_STATES.PAUSED);
  }

  _syncFallbackClock() {
    if (!this.fallbackActive || !this.fallbackPlaying) return;
    const now = performance.now();
    const dt = Math.max(0, (now - this.fallbackAnchorMs) / 1000);
    this.fallbackAnchorMs = now;
    this.fallbackPosSec += dt;
    const dur = this.getDuration();
    if (dur > 0 && this.fallbackPosSec >= dur) {
      this.fallbackPosSec = dur;
      this.fallbackPlaying = false;
      this._setState(AUDIO_STATES.COMPLETED);
      this.onEnded(this.meta);
    }
  }

  async _fetchBlobUrl(src, signal) {
    if (this.blobCache.has(src)) return this.blobCache.get(src);
    if (this.inflightFetches.has(src)) return this.inflightFetches.get(src);
    const p = fetch(src, { signal, cache: 'force-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        this.blobCache.set(src, url);
        this.inflightFetches.delete(src);
        return url;
      })
      .catch((err) => {
        this.inflightFetches.delete(src);
        throw err;
      });
    this.inflightFetches.set(src, p);
    return p;
  }

  prefetch(src) {
    if (!src || this.blobCache.has(src) || this.inflightFetches.has(src)) return;
    this._fetchBlobUrl(src).catch(() => { /* silent background prefetch */ });
  }

  async loadAndPlay({ chapterIdx, lang, src, durationHint = 10, autoPlay = true, startSec = 0 }) {
    const sameMeta =
      this.meta &&
      this.meta.chapterIdx === chapterIdx &&
      this.meta.lang === lang &&
      this.meta.src === src;

    if (sameMeta && !this.fallbackActive && this.audio.src && startSec <= 0.05) {
      if (autoPlay && this.audio.paused) {
        try {
          if (this.state === AUDIO_STATES.COMPLETED) this.audio.currentTime = 0;
          await this.audio.play();
          this._setState(AUDIO_STATES.PLAYING);
        } catch {
          this._engageFallback(true);
        }
      }
      return;
    }

    // Abort previous load cleanly
    if (this.abortCtrl) {
      try { this.abortCtrl.abort(); } catch { /* ignore */ }
    }
    const seq = ++this.loadSeq;
    this._cancelPendingSeek();
    const ctrl = new AbortController();
    this.abortCtrl = ctrl;

    try { this.audio.pause(); } catch { /* ignore */ }
    this.fallbackActive = false;
    this.fallbackPlaying = false;
    this.fallbackPosSec = Math.max(0, startSec);
    this.fallbackAnchorMs = performance.now();
    this.meta = { chapterIdx, lang, src, durationHint: Math.max(0.5, Number(durationHint) || 10) };

    if (!src) {
      this._engageFallback(autoPlay);
      return;
    }

    this._setState(AUDIO_STATES.LOADING);

    let blobUrl;
    try {
      blobUrl = await this._fetchBlobUrl(src, ctrl.signal);
    } catch (err) {
      if (seq !== this.loadSeq || (err && err.name === 'AbortError')) return;
      this._engageFallback(autoPlay);
      return;
    }
    if (seq !== this.loadSeq) return;

    this.audio.muted = this.muted;
    this.audio.src = blobUrl;
    this.audio.load();

    // loadedmetadata seek guard: never flash 0:00 when jumping mid-chapter
    if (startSec > 0.05) {
      await new Promise((resolve) => {
        if (this.audio.readyState >= 1) {
          resolve();
          return;
        }
        const onMeta = () => { cleanup(); resolve(); };
        const onErr = () => { cleanup(); resolve(); };
        const cleanup = () => {
          this.audio.removeEventListener('loadedmetadata', onMeta);
          this.audio.removeEventListener('error', onErr);
        };
        this.audio.addEventListener('loadedmetadata', onMeta, { once: true });
        this.audio.addEventListener('error', onErr, { once: true });
        setTimeout(() => { cleanup(); resolve(); }, 1200);
      });
      if (seq !== this.loadSeq) return;
      const dur = Number.isFinite(this.audio.duration) && this.audio.duration > 0 ? this.audio.duration : durationHint;
      try {
        this.audio.currentTime = Math.min(Math.max(0, startSec), Math.max(0, dur - 0.05));
      } catch { /* ignore */ }
    }

    if (!autoPlay) {
      this._setState(AUDIO_STATES.PAUSED);
      return;
    }

    try {
      await this.audio.play();
      if (seq !== this.loadSeq) return;
      this.fallbackActive = false;
      this._setState(AUDIO_STATES.PLAYING);
    } catch {
      if (seq !== this.loadSeq) return;
      // Browser autoplay restriction (or headless audio sink): keep blob ready and advance monotonically
      this._engageFallback(true);
    }
  }

  async togglePlay() {
    if (!this.meta) return false;
    if (this.isPlaying()) {
      this.pause();
      return false;
    }
    await this.play();
    return this.isPlaying();
  }

  async play() {
    if (!this.meta) return;
    if (this.state === AUDIO_STATES.COMPLETED) {
      this.seekToFraction(0);
    }
    if (this.fallbackActive && this.audio.src) {
      // User gesture may now unlock real audio playback seamlessly from fallback position
      const resumeAt = this.fallbackPosSec;
      this.fallbackActive = false;
      this.fallbackPlaying = false;
      try {
        if (this.audio.readyState >= 1) {
          this.audio.currentTime = Math.min(resumeAt, Math.max(0, this.getDuration() - 0.05));
        }
        await this.audio.play();
        this._setState(AUDIO_STATES.PLAYING);
        return;
      } catch {
        this._engageFallback(true);
        return;
      }
    }
    if (this.fallbackActive) {
      this.fallbackPlaying = true;
      this.fallbackAnchorMs = performance.now();
      this._setState(AUDIO_STATES.PLAYING);
      return;
    }
    try {
      await this.audio.play();
      this._setState(AUDIO_STATES.PLAYING);
    } catch {
      this._engageFallback(true);
    }
  }

  pause() {
    if (!this.meta) return;
    if (this.fallbackActive) {
      this._syncFallbackClock();
      this.fallbackPlaying = false;
      this._setState(AUDIO_STATES.PAUSED);
      return;
    }
    try { this.audio.pause(); } catch { /* ignore */ }
    if (this.state !== AUDIO_STATES.IDLE && this.state !== AUDIO_STATES.COMPLETED) {
      this._setState(AUDIO_STATES.PAUSED);
    }
  }

  _cancelPendingSeek() {
    if (this._pendingSeekHandler) {
      this.audio.removeEventListener('loadedmetadata', this._pendingSeekHandler);
      this._pendingSeekHandler = null;
    }
  }

  seekToFraction(frac) {
    if (!this.meta) return;
    this._cancelPendingSeek();
    const clamped = Math.max(0, Math.min(1, Number(frac) || 0));
    const dur = this.getDuration();
    const target = clamped * dur;
    if (this.fallbackActive) {
      this.fallbackPosSec = target;
      this.fallbackAnchorMs = performance.now();
      if (this.state === AUDIO_STATES.COMPLETED && clamped < 0.99) {
        this._setState(AUDIO_STATES.PAUSED);
      }
      this.onTimeUpdate(this.getSnapshot());
      return;
    }
    const seq = this.loadSeq;
    const targetMeta = this.meta;
    const prevState = this.state;
    this._setState(AUDIO_STATES.SEEKING);
    const applySeek = () => {
      if (this._pendingSeekHandler === applySeek) this._pendingSeekHandler = null;
      if (seq !== this.loadSeq || this.meta !== targetMeta) return;
      const liveDur = this.getDuration() || dur;
      const liveTarget = clamped * liveDur;
      try {
        this.audio.currentTime = Math.min(liveTarget, Math.max(0, liveDur - 0.02));
      } catch { /* ignore */ }
      if (prevState === AUDIO_STATES.PLAYING || (prevState === AUDIO_STATES.SEEKING && !this.audio.paused)) {
        this._setState(AUDIO_STATES.PLAYING);
      } else {
        this._setState(AUDIO_STATES.PAUSED);
      }
      this.onTimeUpdate(this.getSnapshot());
    };
    if (this.audio.readyState >= 1) {
      applySeek();
    } else {
      this._pendingSeekHandler = applySeek;
      this.audio.addEventListener('loadedmetadata', applySeek, { once: true });
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    this.audio.muted = this.muted;
    return this.muted;
  }

  stop() {
    this.loadSeq++;
    this._cancelPendingSeek();
    if (this.abortCtrl) {
      try { this.abortCtrl.abort(); } catch { /* ignore */ }
      this.abortCtrl = null;
    }
    try {
      this.audio.pause();
      this.audio.currentTime = 0;
    } catch { /* ignore */ }
    this.fallbackActive = false;
    this.fallbackPlaying = false;
    this.fallbackPosSec = 0;
    this.meta = null;
    this._setState(AUDIO_STATES.IDLE);
  }

  isPlaying() {
    if (this.fallbackActive) return this.fallbackPlaying;
    return this.state === AUDIO_STATES.PLAYING || this.state === AUDIO_STATES.BUFFERING;
  }

  isLoading() {
    return this.state === AUDIO_STATES.LOADING || this.state === AUDIO_STATES.BUFFERING;
  }

  getCurrentTime() {
    if (!this.meta) return 0;
    if (this.fallbackActive) {
      this._syncFallbackClock();
      return Math.min(this.getDuration(), this.fallbackPosSec);
    }
    return Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
  }

  getDuration() {
    if (!this.meta) return 0;
    if (!this.fallbackActive && Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      return this.audio.duration;
    }
    return this.meta.durationHint || 0;
  }

  getSnapshot() {
    return {
      audioState: this.state,
      muted: this.muted,
      currentTime: Number(this.getCurrentTime().toFixed(2)),
      duration: Number(this.getDuration().toFixed(2)),
      blobCachedCount: this.blobCache.size,
      src: this.meta ? this.meta.src : null,
      lang: this.meta ? this.meta.lang : null,
      chapterIdx: this.meta ? this.meta.chapterIdx : -1,
      fallbackActive: this.fallbackActive,
    };
  }

  dispose() {
    this.stop();
    for (const url of this.blobCache.values()) {
      try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    }
    this.blobCache.clear();
  }
}
