import { LogOut } from 'lucide-react';
import { useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { navigate } from '../router.js';
import Popover from './Popover.jsx';

const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || '?';

const megabytes = (bytes) => (bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0);

function Meter({ label, used, limit, detail }) {
  const ratio = limit > 0 ? Math.min(1, used / limit) : 1;
  const level = ratio >= 1 ? 'full' : ratio >= 0.8 ? 'high' : 'ok';
  return (
    <div className="meter">
      <div className="meter-label">
        <span>{label}</span>
        <span className="meter-detail">{detail}</span>
      </div>
      <div className={`meter-track meter-${level}`} role="meter" aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit} aria-label={label}>
        <div className="meter-fill" style={{ width: `${ratio * 100}%` }} />
      </div>
    </div>
  );
}

// The account button at the bottom of the sidebar: name, usage and sign-out.
export default function AccountMenu({ onBeforeSignOut }) {
  const { user, usage, logout, refresh } = useAuth();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);

  const toggle = () => {
    if (!open) refresh(); // show fresh numbers
    setOpen((value) => !value);
  };

  // Save any edits still waiting (usually none), then sign out to the home page right away.
  const signOut = async () => {
    setOpen(false);
    await onBeforeSignOut?.();
    navigate('/', { replace: true });
    logout();
  };

  const ai = usage?.ai;
  const storage = usage?.storage;

  return (
    <div className="account popover-anchor" ref={anchorRef}>
      <button type="button" className="account-button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog">
        <span className="avatar" aria-hidden="true">
          {initials(user?.name)}
        </span>
        <span className="account-name">{user?.name}</span>
      </button>

      <Popover open={open} onClose={() => setOpen(false)} anchorRef={anchorRef} label="Account" className="account-popover">
        <div className="account-header">
          <span className="avatar large" aria-hidden="true">
            {initials(user?.name)}
          </span>
          <div>
            <strong>{user?.name}</strong>
            <span>{user?.email}</span>
          </div>
        </div>

        {ai && storage && (
          <div className="account-usage">
            <Meter label="AI today" used={ai.today} limit={ai.dailyLimit} detail={`${ai.today} of ${ai.dailyLimit}`} />
            <Meter label="AI this month" used={ai.thisMonth} limit={ai.monthlyLimit} detail={`${ai.thisMonth} of ${ai.monthlyLimit}`} />
            <Meter
              label="Photo storage"
              used={storage.used}
              limit={storage.limit}
              detail={`${megabytes(storage.used)} of ${megabytes(storage.limit)} MB`}
            />
            <p className="account-note">AI requests renew daily at midnight UTC and monthly on the 1st.</p>
          </div>
        )}

        <button type="button" className="menu-item plain sign-out" onClick={signOut}>
          <LogOut className="menu-icon" aria-hidden="true" />
          Sign Out
        </button>
      </Popover>
    </div>
  );
}
