import type { Curve } from '../types';

const ACTIVE_CLASS = 'curveforge-preview--running';
const GHOST_CLASS = 'curveforge-ghost';
const RUNNER_CLASS = 'curveforge-runner';

export interface PreviewHandlers {
  onProgress?: (progress: number) => void;
  onFinish?: () => void;
}

/**
 * Animation preview: a runner element travels across its container using the
 * curve's cubic-bezier timing over a controllable duration. Supports
 * play/pause/restart and ghost overlays for library curves (compare mode).
 * Respects prefers-reduced-motion: animations are not started automatically
 * and run instantly to their end state when reduced motion is on.
 */
export class AnimationPreview {
  private container: HTMLElement;
  private runner: HTMLElement;
  private track: HTMLElement;
  private handlers: PreviewHandlers = {};
  private curve: Curve = { p1x: 0.25, p1y: 0.1, p2x: 0.25, p2y: 1 };
  private durationMs = 1000;
  private animation: Animation | null = null;
  private ghosts: HTMLElement[] = [];
  private anims: Animation[] = [];
  private startedAt = 0;
  private pausedTime = 0;
  private reducedMotion = false;
  private running = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.track = document.createElement('div');
    this.track.className = 'curveforge-track';
    this.track.style.position = 'relative';
    this.track.style.width = '100%';
    this.track.style.height = '36px';
    this.track.style.border = '1px solid #e2e8f0';
    this.track.style.borderRadius = '8px';
    this.track.style.overflow = 'hidden';

    this.runner = document.createElement('div');
    this.runner.className = RUNNER_CLASS;
    this.runner.style.position = 'absolute';
    this.runner.style.left = '0';
    this.runner.style.top = '0';
    this.runner.style.bottom = '0';
    this.runner.style.width = '20px';
    this.runner.style.background = '#0f172a';
    this.runner.style.borderRadius = '4px';
    this.runner.style.transform = 'translateX(-100%)';
    this.runner.style.transition = 'none';
    this.track.appendChild(this.runner);
    container.appendChild(this.track);

    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  setHandlers(handlers: PreviewHandlers): void {
    this.handlers = handlers;
  }

  setCurve(curve: Curve): void {
    this.curve = curve;
    this.restyleRunner();
    if (this.running) this.restart();
  }

  setDuration(ms: number): void {
    this.durationMs = Math.max(200, Math.min(10000, ms));
    if (this.running) this.restart();
  }

  setReducedMotion(value: boolean): void {
    this.reducedMotion = value;
    if (!value && !this.running) this.renderStatic(0);
  }

  private restyleRunner(): void {
    this.runner.style.transition = 'none';
    this.runner.style.animation = 'none';
    this.runner.style.transform = `translateX(-100%)`;
  }

  private renderStatic(progress: number): void {
    // progress in [0,1]
    const clamp = Math.min(1, Math.max(0, progress));
    this.runner.style.transform = `translateX(${clamp * 100 - 100}%)`;
    this.runner.style.opacity = clamp > 0 ? '1' : '0.5';
    this.handlers.onProgress?.(clamp);
  }

  play(): void {
    if (this.running) return;
    if (this.reducedMotion) {
      this.renderStatic(1);
      this.handlers.onFinish?.();
      return;
    }
    this.running = true;
    this.container.classList.add(ACTIVE_CLASS);
    this.track.classList.add(ACTIVE_CLASS);
    this.startedAt = performance.now() - this.pausedTime;
    this.runGhosts();
    this.animateRunner();
  }

  private animateRunner(): void {
    const easing = `cubic-bezier(${this.curve.p1x}, ${this.curve.p1y}, ${this.curve.p2x}, ${this.curve.p2y})`;
    const anim = this.runner.animate(
      [{ transform: 'translateX(-100%)' }, { transform: 'translateX(0%)' }],
      {
        duration: this.durationMs,
        easing,
        fill: 'both',
      },
    );
    anim.startTime = this.startedAt;
    this.animation = anim;
    anim.onfinish = () => {
      this.running = false;
      this.container.classList.remove(ACTIVE_CLASS);
      this.track.classList.remove(ACTIVE_CLASS);
      this.renderStatic(1);
      this.handlers.onFinish?.();
    };
    anim.oncancel = () => {
      if (this.running) {
        this.pausedTime = performance.now() - this.startedAt;
        this.running = false;
      }
    };
    this.tick();
  }

  private tick(): void {
    if (!this.running || !this.animation) return;
    const p = Math.min(1, Math.max(0, (performance.now() - this.startedAt) / this.durationMs));
    this.handlers.onProgress?.(p);
    requestAnimationFrame(() => this.tick());
  }

  pause(): void {
    if (!this.running) return;
    this.animation?.pause();
    this.running = false;
    this.pausedTime = performance.now() - this.startedAt;
    this.container.classList.remove(ACTIVE_CLASS);
    this.track.classList.remove(ACTIVE_CLASS);
  }

  restart(): void {
    this.stopAnims();
    this.running = false;
    this.pausedTime = 0;
    this.renderStatic(0);
    this.container.classList.remove(ACTIVE_CLASS);
    this.track.classList.remove(ACTIVE_CLASS);
  }

  private stopAnims(): void {
    this.animation?.cancel();
    this.animation = null;
    this.anims.forEach((a) => a.cancel());
    this.anims = [];
    this.ghosts.forEach((g) => g.remove());
    this.ghosts = [];
  }

  private runGhosts(): void {
    // Ghosts are driven by compare mode; see showGhosts.
  }

  /** Show ghost overlays for library curves (compare mode). */
  showGhosts(curves: Record<string, Curve>): void {
    this.stopGhostsOnly();
    const ids = Object.keys(curves);
    ids.forEach((id) => {
      const c = curves[id];
      const ghost = document.createElement('div');
      ghost.className = GHOST_CLASS;
      ghost.style.position = 'absolute';
      ghost.style.left = '0';
      ghost.style.top = '0';
      ghost.style.bottom = '0';
      ghost.style.width = '16px';
      ghost.style.borderRadius = '3px';
      ghost.style.opacity = '0.35';
      ghost.style.transform = 'translateX(-100%)';
      ghost.style.transition = 'none';
      ghost.dataset.curveId = id;
      const color = ghostColor(id);
      ghost.style.background = color;
      this.track.appendChild(ghost);
      this.ghosts.push(ghost);
      if (this.reducedMotion) {
        ghost.style.transform = 'translateX(0%)';
        return;
      }
      const easing = `cubic-bezier(${c.p1x}, ${c.p1y}, ${c.p2x}, ${c.p2y})`;
      const anim = ghost.animate(
        [{ transform: 'translateX(-100%)' }, { transform: 'translateX(0%)' }],
        { duration: this.durationMs, easing, fill: 'both' },
      );
      anim.startTime = this.startedAt || performance.now();
      this.anims.push(anim);
    });
  }

  private stopGhostsOnly(): void {
    this.anims.forEach((a) => a.cancel());
    this.anims = [];
    this.ghosts.forEach((g) => g.remove());
    this.ghosts = [];
  }

  hideGhosts(): void {
    this.stopGhostsOnly();
  }

  destroy(): void {
    this.stopAnims();
    this.track.remove();
  }
}

function ghostColor(id: string): string {
  const hues = ['#ef4444', '#0ea5e9', '#10b981', '#f59e0b', '#a855f7', '#ec4899'];
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) % hues.length;
  return hues[h];
}
