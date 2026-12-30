import { initialsFor } from '../../lib/accounts.ts';

interface AvatarViewProps {
  user: {
    avatar_url?: string | null;
    first_name?: string;
    firstName?: string;
    last_name?: string;
    lastName?: string;
    username?: string;
  } | null;
  className?: string;
  id?: string;
  plusRing?: boolean;
}

export function AvatarView({ user, className = 'avatar', id, plusRing = false }: AvatarViewProps) {
  const inner = user?.avatar_url ? (
    <span className={className} id={id}>
      <img src={user.avatar_url} alt="" />
    </span>
  ) : (
    <span className={className} id={id}>
      {initialsFor(user)}
    </span>
  );

  if (!plusRing) return inner;

  const isLarge = /\b(?:lg|xl)\b/.test(className);
  return (
    <span className={`bs-plus-avatar-wrap${isLarge ? ' is-large' : ''}`}>
      <span className="bs-plus-ring" aria-hidden="true" />
      <span className="bs-plus-avatar-core">{inner}</span>
    </span>
  );
}
