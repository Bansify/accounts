import { Icon } from '../../components/Icon.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { bansifyEmail } from '../../lib/config.ts';
import { formatProfileBirthday } from '../../lib/profileDate.ts';
import { AvatarView } from './AvatarView.tsx';
import type { DialogKind } from './shellConfig.ts';

interface PersonalTabProps {
  visible: boolean;
  user: UserProfile;
  onOpenDialog: (dialog: DialogKind) => void;
}

export function PersonalTab({ visible, user, onOpenDialog }: PersonalTabProps) {
  const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;
  const email = bansifyEmail(user.username);
  const phone = user.phone_number || user.phone || 'Not set';

  return (
    <section className={`me-section${visible ? '' : ' hidden'}`} id="section-personal">
      <div className="me-section-label">Privacy &amp; personalisation</div>
      <h1 className="me-section-title">Personal info</h1>

      <div className="card" data-shell-tab="personal">
        <div className="card-title">Photo</div>
        <div className="card-subtitle">
          Your profile photo appears across Bansify services. PNG, JPEG or WebP input up to 8 MB;
          the saved image is a 256 × 256 JPEG under 2 MB. Preview the framing before saving.
        </div>
        <div className="photo-preview-wrap" style={{ justifyContent: 'flex-start' }}>
          <span className="avatar-photo-wrap">
            <AvatarView user={user} className="avatar lg" id="pi-photo" />
            <button
              type="button"
              className="avatar-photo-overlay"
              id="pi-photo-edit"
              aria-label="Change photo"
              onClick={() => onOpenDialog({ type: 'photo' })}
            >
              <Icon name="photo_camera" />
            </button>
          </span>
        </div>
      </div>

      <div className="card" data-shell-tab="personal">
        <div className="card-title">Profile details</div>
        <div className="card-subtitle">
          Manage your profile and contact details. Sharing depends on the service you use.
        </div>
        <div id="alert-personal" className="alert alert-error hidden" style={{ marginBottom: 10 }} />
        <button
          type="button"
          className="setting-row"
          data-dialog="name"
          onClick={() => onOpenDialog({ type: 'name' })}
        >
          <span className="setting-icon">
            <Icon name="person" />
          </span>
          <span className="setting-main">
            <span className="setting-label">Name</span>
            <span className="setting-value" id="pi-name">
              {fullName}
            </span>
          </span>
          <Icon name="chevron_right" className="msym setting-chevron" />
        </button>

        <details className="optional-profile">
          <summary>Optional profile details</summary>
          <p className="card-subtitle">
            Birthday and gender are optional. Saving them does not change sharing permissions.
          </p>
          <button
            type="button"
            className="setting-row"
            data-dialog="dob"
            onClick={() => onOpenDialog({ type: 'dob' })}
          >
            <span className="setting-icon">
              <Icon name="cake" />
            </span>
            <span className="setting-main">
              <span className="setting-label">Date of birth</span>
              <span className="setting-value" id="pi-dob">
                {formatProfileBirthday(user.date_of_birth)}
              </span>
            </span>
            <Icon name="chevron_right" className="msym setting-chevron" />
          </button>

          <button
            type="button"
            className="setting-row"
            data-dialog="gender"
            onClick={() => onOpenDialog({ type: 'gender' })}
          >
            <span className="setting-icon">
              <Icon name="diversity_3" />
            </span>
            <span className="setting-main">
              <span className="setting-label">Gender</span>
              <span className="setting-value" id="pi-gender">
                {user.gender || 'Not set'}
              </span>
            </span>
            <Icon name="chevron_right" className="msym setting-chevron" />
          </button>
        </details>
      </div>

      <div className="card" data-shell-tab="contact">
        <div className="card-title">Contact info</div>
        <div className="card-subtitle">Your account identifier and recovery contact methods.</div>
        <div className="setting-row" aria-label="Fixed account identifier">
          <span className="setting-icon">
            <Icon name="alternate_email" />
          </span>
          <span className="setting-main">
            <span className="setting-label">Account email address</span>
            <span className="setting-value mono" id="pi-email">
              {email}
            </span>
            <span className="setting-hint">
              Username-based identifier. This address does not confirm that a Mail mailbox has been
              created.
            </span>
          </span>
          <span className="tag">Fixed</span>
        </div>

        <button
          type="button"
          className="setting-row"
          data-dialog="phone"
          onClick={() => onOpenDialog({ type: 'phone' })}
        >
          <span className="setting-icon">
            <Icon name="call" />
          </span>
          <span className="setting-main">
            <span className="setting-label">Phone number</span>
            <span className="setting-value" id="pi-phone">
              {phone}
            </span>
            <span className="setting-hint">
              Optional sign-in identifier. Phone ownership is not verified; SMS recovery is not
              available.
            </span>
          </span>
          <Icon name="chevron_right" className="msym setting-chevron" />
        </button>

        <button
          type="button"
          className="setting-row"
          data-dialog="recovery"
          onClick={() => onOpenDialog({ type: 'recovery' })}
        >
          <span className="setting-icon">
            <Icon name="mark_email_read" />
          </span>
          <span className="setting-main">
            <span className="setting-label">Recovery email</span>
            <span className="setting-value" id="pi-recovery">
              {user.recovery_email || 'Not set'}
            </span>
            <span className="setting-hint">
              A separate recovery address, not your account email.
            </span>
          </span>
          <Icon name="chevron_right" className="msym setting-chevron" />
        </button>
      </div>

      <div className="card" id="profile-visibility" data-shell-tab="personal">
        <div className="card-title">Profile visibility</div>
        <p className="card-subtitle">
          Sharing is managed by the service where you use your profile. This page has no
          public/private sharing switch and does not change those permissions.
        </p>
      </div>
    </section>
  );
}
