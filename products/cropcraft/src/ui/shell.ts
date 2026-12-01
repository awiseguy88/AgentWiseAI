// UI shell: theme toggle, responsive layout.

import { Settings } from '../types';

export function initShell(settings: Settings): { themeToggle: HTMLButtonElement } {
  const root = document.documentElement;
  root.classList.toggle('dark', settings.theme === 'dark');

  const themeToggle = document.createElement('button');
  themeToggle.className = 'theme-toggle';
  themeToggle.setAttribute('aria-label', 'Toggle dark mode');
  themeToggle.innerHTML = settings.theme === 'dark' ? '☀️' : '🌙';
  themeToggle.addEventListener('click', () => {
    const isDark = root.classList.toggle('dark');
    themeToggle.innerHTML = isDark ? '☀️' : '🌙';
    settings.theme = isDark ? 'dark' : 'light';
  });

  document.querySelector('.header')?.appendChild(themeToggle);

  return { themeToggle };
}

export function showEmpty(): void {
  const empty = document.getElementById('empty');
  const stage = document.getElementById('stage');
  if (empty) empty.style.display = 'flex';
  if (stage) stage.style.display = 'none';
}

export function showStage(): void {
  const empty = document.getElementById('empty');
  const stage = document.getElementById('stage');
  if (empty) empty.style.display = 'none';
  if (stage) stage.style.display = 'block';
}

export function setError(msg: string): void {
  const el = document.getElementById('error');
  if (el) {
    el.textContent = msg;
    el.style.display = 'block';
  }
}

export function clearError(): void {
  const el = document.getElementById('error');
  if (el) el.style.display = 'none';
}

export function getToolbar(): HTMLElement {
  return document.getElementById('toolbar')!;
}

export function getCanvasWrap(): HTMLElement {
  return document.getElementById('canvasWrap')!;
}