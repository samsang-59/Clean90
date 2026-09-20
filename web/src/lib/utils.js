// UI helpers — Phase 5.
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

// cn() class-name helper (clsx + tailwind-merge).
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

// "2026-08-09" -> "Aug 9" (for cooldown copy).
export function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Whole days from today until an ISO date (>= 0).
export function daysUntil(iso) {
  if (!iso) return 0;
  const target = new Date(`${iso}T00:00:00`);
  const now = new Date();
  const ms = target - new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round(ms / 86400000));
}

// Pull the human message off an ApiError (or any thrown value).
export function errorMessage(err, fallback = 'Something went wrong') {
  return err?.message || fallback;
}
