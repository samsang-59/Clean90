// Button primitive — Phase 5. Variants map to the handoff's CTA styles.
import { cn } from '../../lib/utils.js';

const VARIANTS = {
  primary: 'ec-btn-primary font-bold',
  ghost: 'ec-btn-ghost font-semibold',
};

const SIZES = {
  md: 'py-3.5 px-5 text-[15px] rounded-2xl',
  lg: 'py-4 px-10 text-[15.5px] rounded-2xl',
  block: 'w-full py-4 text-[15px] rounded-xl',
};

export function Button({ variant = 'primary', size = 'md', className, ...props }) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 font-sans disabled:pointer-events-none',
        VARIANTS[variant] ?? VARIANTS.primary,
        SIZES[size] ?? SIZES.md,
        className
      )}
      {...props}
    />
  );
}

export default Button;
