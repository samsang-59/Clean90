// Card primitive — Phase 5. The standard rounded surface (surface fill + border).
import { cn } from '../../lib/utils.js';

export function Card({ className, ...props }) {
  return <div className={cn('ec-card rounded-[20px]', className)} {...props} />;
}

export default Card;
