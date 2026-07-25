// cn() class-name helper — Phase 5 (clsx + tailwind-merge). Same as JobPilot.
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
export function cn(...inputs) { return twMerge(clsx(inputs)); }
