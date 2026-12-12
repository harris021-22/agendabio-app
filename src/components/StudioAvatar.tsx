import { useState } from 'react';

interface StudioAvatarProps {
  name: string;
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function StudioAvatar({ name, logoUrl, size = 'lg' }: StudioAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const sizeClass =
    size === 'sm'
      ? 'h-10 w-10 text-sm'
      : size === 'md'
        ? 'h-14 w-14 text-base'
        : 'h-20 w-20 text-xl';

  if (logoUrl && !imgError) {
    return (
      <img
        src={logoUrl}
        alt={name}
        onError={() => setImgError(true)}
        className={`${sizeClass} shrink-0 rounded-2xl border border-zinc-200 object-cover bg-white`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-2xl font-bold tracking-tight shadow-xs`}
      style={{
        backgroundColor: 'var(--studio-primary)',
        color: 'var(--studio-primary-fg)',
      }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}
