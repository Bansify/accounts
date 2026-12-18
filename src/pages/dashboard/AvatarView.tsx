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
}

export function AvatarView({ user, className = 'avatar', id }: AvatarViewProps) {
  if (user?.avatar_url) {
    return (
      <span className={className} id={id}>
        <img src={user.avatar_url} alt="" />
      </span>
    );
  }
  return (
    <span className={className} id={id}>
      {initialsFor(user)}
    </span>
  );
}
