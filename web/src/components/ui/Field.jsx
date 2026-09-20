// Input / Textarea / Label primitives — Phase 5. Styled to the handoff inputs.
import { cn } from '../../lib/utils.js';

export function Input({ className, ...props }) {
  return (
    <input
      className={cn(
        'ec-input rounded-xl px-[15px] py-[14px] text-[14px] font-medium font-sans',
        className
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }) {
  return (
    <textarea
      className={cn(
        'ec-input rounded-xl px-[15px] py-[12px] text-[13.5px] font-medium font-sans resize-none',
        className
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }) {
  return (
    <label
      className={cn(
        'text-[11px] font-medium uppercase tracking-[1px] text-ink/50 font-sans',
        className
      )}
      {...props}
    />
  );
}

export default Input;
