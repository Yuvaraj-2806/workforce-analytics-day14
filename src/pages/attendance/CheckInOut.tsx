import { useEffect, useState, useCallback } from 'react';
import { Clock, LogIn, LogOut, CheckCircle2, AlertTriangle, Timer, CalendarDays, Coffee, PlayCircle, WifiOff, Bell } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import * as api from '../../services/attendanceApi';
import type { AttendanceSession } from '../../services/attendanceApi';
import { useAttendanceSocket } from '../../hooks/useAttendanceSocket';
import styles from '../../styles/checkinout.module.css';

type Feedback = { type: 'success' | 'error' | 'warning'; text: string } | null;

const STATUS_LABEL: Record<string, string> = {
  checked_in: 'Checked In',
  on_break: 'On Break',
  working: 'Working',
  checked_out: 'Checked Out',
};
const STATUS_COLOR: Record<string, { bg: string; fg: string }> = {
  checked_in: { bg: 'rgba(16,185,129,0.15)', fg: '#10b981' },
  working: { bg: 'rgba(16,185,129,0.15)', fg: '#10b981' },
  on_break: { bg: 'rgba(245,158,11,0.15)', fg: '#f59e0b' },
  checked_out: { bg: 'rgba(59,130,246,0.15)', fg: '#3b82f6' },
};

function formatDuration(seconds: number | null) {
  if (seconds == null) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}
function formatTime(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

export default function CheckInOut() {
  const { user, attendanceToken } = useAuth();
  const [now, setNow] = useState(new Date());
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [queuedCount, setQueuedCount] = useState(api.getQueuedActionCount());
  const [loadError, setLoadError] = useState<string | null>(null);

  const { connected, lastStatusEvent, notifications } = useAttendanceSocket(attendanceToken);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const refresh = useCallback(async () => {
    if (!attendanceToken) return;
    try {
      const { session: s } = await api.getCurrentSession(attendanceToken);
      setSession(s);
      setLoadError(null);
    } catch {
      setLoadError('Unable to reach the attendance server. Showing last known state.');
    } finally {
      setLoading(false);
    }
  }, [attendanceToken]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Re-sync when the server pushes a status change for this user (e.g. from another tab/device).
  useEffect(() => {
    if (lastStatusEvent && lastStatusEvent.userId === user?.id) refresh();
  }, [lastStatusEvent, refresh, user?.id]);

  useEffect(() => {
    const onOnline = async () => {
      setIsOnline(true);
      if (attendanceToken) {
        const result = await api.syncOfflineQueue(attendanceToken).catch(() => null);
        setQueuedCount(api.getQueuedActionCount());
        if (result && result.synced > 0) {
          setFeedback({ type: 'success', text: `Synced ${result.synced} offline attendance action(s).` });
          refresh();
        }
      }
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [attendanceToken, refresh]);

  if (!user) return null;
  if (!attendanceToken) {
    return (
      <div className={styles.wrapper}>
        <div className={`${styles.banner} ${styles.bannerWarning}`}>
          <AlertTriangle size={18} />
          <span>
            Connecting to the attendance server… If this persists, make sure the backend is running
            (<code>cd server && npm install && npm run dev</code>) and reload.
          </span>
        </div>
      </div>
    );
  }

  const status = session?.status;
  const canCheckIn = !session || session.status === 'checked_out';
  const canBreak = status === 'checked_in' || status === 'working';
  const canResume = status === 'on_break';
  const canCheckOut = status === 'checked_in' || status === 'on_break' || status === 'working';

  async function withAction(fn: () => Promise<{ session: AttendanceSession; queued: boolean }>, successText: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const result = await fn();
      setQueuedCount(api.getQueuedActionCount());
      if (result.queued) {
        setFeedback({ type: 'warning', text: 'You appear to be offline. This action was saved and will sync automatically once you reconnect.' });
      } else {
        setSession(result.session);
        setFeedback({ type: 'success', text: successText });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Something went wrong. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  const handleCheckIn = async () => {
    const loc = await api.getCurrentLocation();
    withAction(() => api.checkIn(attendanceToken, loc), 'Checked in successfully.');
  };
  const handleBreakStart = () => withAction(() => api.startBreak(attendanceToken).then((r) => r as any), 'Break started.');
  const handleBreakEnd = () => withAction(() => api.endBreak(attendanceToken).then((r) => r as any), 'Break ended. Back to work!');
  const handleCheckOut = async () => {
    const loc = await api.getCurrentLocation();
    withAction(() => api.checkOut(attendanceToken, loc), 'Checked out successfully.');
  };

  const statusColor = status ? STATUS_COLOR[status] : undefined;

  return (
    <div className={styles.wrapper}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>
            <Clock size={26} color="#10b981" /> Check-In / Check-Out
          </h1>
          <p className={styles.subtitle}>
            Server-verified attendance. Every check-in, break, and check-out is timestamped by the backend clock,
            never your device's clock.
            <span style={{ marginLeft: 10 }}>
              <span className={`${styles.liveDot} ${connected ? styles.liveDotOn : styles.liveDotOff}`} />
              {connected ? 'Live' : 'Reconnecting…'}
            </span>
          </p>
        </div>
        <div className={styles.clockChip}>
          <span className={styles.clockTime}>
            {now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </span>
          <span className={styles.clockDate}>
            {now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
        </div>
      </div>

      {!isOnline && (
        <div className={`${styles.banner} ${styles.bannerWarning}`}>
          <WifiOff size={18} />
          <span>
            You're offline. Attendance actions will be saved locally and synced automatically when your connection returns.
            {queuedCount > 0 && ` (${queuedCount} pending)`}
          </span>
        </div>
      )}
      {loadError && (
        <div className={`${styles.banner} ${styles.bannerWarning}`}>
          <AlertTriangle size={18} />
          <span>{loadError}</span>
        </div>
      )}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`${styles.banner} ${
            feedback.type === 'success' ? styles.bannerSuccess : feedback.type === 'warning' ? styles.bannerWarning : styles.bannerError
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className={styles.grid}>
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>
            <CalendarDays size={17} /> Today's Attendance — {user.name}
          </h2>

          <div className={styles.timeline}>
            <div className={styles.timelineStep}>
              <div className={`${styles.timelineDot} ${session ? (session.isLate ? styles.timelineDotLate : styles.timelineDotActive) : ''}`} />
              <div className={styles.timelineLabel}>Check-In</div>
              <div className={styles.timelineValue}>{formatTime(session?.checkInAt)}</div>
            </div>
            <div className={`${styles.timelineLine} ${session?.checkOutAt ? styles.timelineLineActive : ''}`} />
            <div className={styles.timelineStep}>
              <div className={`${styles.timelineDot} ${session?.checkOutAt ? styles.timelineDotActive : ''}`} />
              <div className={styles.timelineLabel}>Check-Out</div>
              <div className={styles.timelineValue}>{formatTime(session?.checkOutAt)}</div>
            </div>
          </div>

          <div className={styles.statRow}>
            <div className={styles.statBox}>
              <div className={styles.statLabel}>Status</div>
              <div className={styles.statValue}>
                {session ? (
                  <span className={styles.pill} style={{ background: statusColor?.bg, color: statusColor?.fg }}>
                    {STATUS_LABEL[session.status]}
                  </span>
                ) : loading ? (
                  <span className={styles.pill}>Loading…</span>
                ) : (
                  <span className={styles.pill} style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                    Not Checked In
                  </span>
                )}
              </div>
            </div>
            <div className={styles.statBox}>
              <div className={styles.statLabel}>Working Hours</div>
              <div className={styles.statValue}>{formatDuration(session?.workingSeconds ?? null)}</div>
            </div>
            <div className={styles.statBox}>
              <div className={styles.statLabel}>Break Time</div>
              <div className={styles.statValue}>{session ? formatDuration(session.totalBreakSeconds) : '—'}</div>
            </div>
          </div>
          {session?.isLate && (
            <p className={styles.helperText} style={{ color: '#f59e0b' }}>
              Late arrival: {session.lateMinutes} min after shift start.
            </p>
          )}
          {session?.overtimeSeconds ? (
            <p className={styles.helperText} style={{ color: '#10b981' }}>
              Overtime recorded: {formatDuration(session.overtimeSeconds)}.
            </p>
          ) : null}
          {session?.locationPermissionDenied && (
            <p className={styles.helperText}>Location permission was denied for this session; recorded without geofence verification.</p>
          )}
          {!!session?.suspiciousFlags?.length && (
            <p className={styles.helperText} style={{ color: '#ef4444' }}>
              Flagged for review: {session.suspiciousFlags.join(', ')}.
            </p>
          )}
        </div>

        <div className={styles.card}>
          <h2 className={styles.cardTitle}>
            <Timer size={17} /> Record Attendance
          </h2>
          <div className={styles.actionCol}>
            <button type="button" className={`${styles.actionBtn} ${styles.checkInBtn}`} onClick={handleCheckIn} disabled={!canCheckIn || busy}>
              <LogIn size={20} /> {canCheckIn ? 'Check In' : 'Already Checked In'}
            </button>

            {canBreak && (
              <button type="button" className={`${styles.actionBtn} ${styles.breakBtn}`} onClick={handleBreakStart} disabled={busy}>
                <Coffee size={20} /> Start Break
              </button>
            )}
            {canResume && (
              <button type="button" className={`${styles.actionBtn} ${styles.resumeBtn}`} onClick={handleBreakEnd} disabled={busy}>
                <PlayCircle size={20} /> Resume Work
              </button>
            )}

            <button type="button" className={`${styles.actionBtn} ${styles.checkOutBtn}`} onClick={handleCheckOut} disabled={!canCheckOut || busy}>
              <LogOut size={20} /> {canCheckOut ? 'Check Out' : 'Already Checked Out'}
            </button>
            <p className={styles.helperText}>
              {!session
                ? 'You need to check in before you can check out.'
                : session.status === 'checked_out'
                ? `You checked out at ${formatTime(session.checkOutAt)}. Working hours: ${formatDuration(session.workingSeconds)}.`
                : 'Your working hours, breaks, lateness, and overtime are all calculated by the server automatically.'}
            </p>
          </div>

          {notifications.length > 0 && (
            <>
              <h2 className={styles.cardTitle} style={{ marginTop: 18 }}>
                <Bell size={16} /> Recent Notifications
              </h2>
              <ul className={styles.notifList}>
                {notifications.slice(0, 5).map((n) => (
                  <li key={n.id} className={styles.notifItem}>
                    {n.message}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
