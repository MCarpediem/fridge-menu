import { useRef, useState } from 'react';
import { Heart } from 'lucide-react';

export function FavoriteButton({
  saved,
  label,
  onToggle,
  disabled = false,
  className = 'icon-button',
  size = 18,
  showText = false,
}: {
  saved: boolean;
  label: string;
  onToggle: () => unknown;
  disabled?: boolean;
  className?: string;
  size?: number;
  showText?: boolean;
}) {
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className={`${className} ${saved ? 'saved' : ''}`}
      aria-label={label}
      aria-pressed={saved}
      aria-busy={pending}
      disabled={disabled || pending}
      onClick={async () => {
        if (running.current) return;
        running.current = true;
        setPending(true);
        try {
          await onToggle();
        } finally {
          running.current = false;
          setPending(false);
        }
      }}
    >
      <Heart size={size} fill={saved ? 'currentColor' : 'none'} />
      {showText && label}
    </button>
  );
}
