import { useEffect, useState } from 'react';
import { ClipboardEdit, Send, CheckCircle2, AlertTriangle, Clock3 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import * as api from '../../services/attendanceApi';
import styles from '../../styles/checkinout.module.css';

const STATUS_PILL: Record<string, { bg: string; fg: string }> = {
  pending: { bg: 'rgba(245,158,11,0.15)', fg: '#f59e0b' },
  approved: { bg: 'rgba(16,185,129,0.15)', fg: '#10b981' },
  rejected: { bg: 'rgba(239,68,68,0.15)', fg: '#ef4444' },
};

export default function Corrections() {
  const { attendanceToken } = useAuth();
  const [workDate, setWorkDate] = useState(new Date().toISOString().slice(0, 10));
  const [checkInTime, setCheckInTime] = useState('');
  const [checkOutTime, setCheckOutTime] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [corrections, setCorrections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!attendanceToken) return;
    try {
      const { corrections } = await api.getCorrections(attendanceToken);
      setCorrections(corrections);
    } catch {
      /* surfaced via feedback on submit instead */
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendanceToken]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!attendanceToken || !reason.trim()) {
      setFeedback({ type: 'error', text: 'Please provide a reason for this correction.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.requestCorrection(attendanceToken, {
        workDate,
        requestedCheckIn: checkInTime ? `${workDate}T${checkInTime}:00.000Z` : undefined,
        requestedCheckOut: checkOutTime ? `${workDate}T${checkOutTime}:00.000Z` : undefined,
        reason: reason.trim(),
      });
      setFeedback({ type: 'success', text: 'Correction request submitted for review.' });
      setReason('');
      setCheckInTime('');
      setCheckOutTime('');
      load();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to submit correction request.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>
            <ClipboardEdit size={24} color="#10b981" /> Attendance Correction Requests
          </h1>
          <p className={styles.subtitle}>Missed a check-in or check-out? Submit a correction for your Manager or HR to review.</p>
        </div>
      </div>

      {feedback && (
        <div role={feedback.type === 'error' ? 'alert' : 'status'} className={`${styles.banner} ${feedback.type === 'success' ? styles.bannerSuccess : styles.bannerError}`}>
          {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className={styles.grid}>
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>New Correction Request</h2>
          <form onSubmit={handleSubmit}>
            <div className={styles.formGroup}>
              <label className={styles.formLabel} htmlFor="workDate">Work Date</label>
              <input id="workDate" type="date" className={styles.formInput} value={workDate} onChange={(e) => setWorkDate(e.target.value)} required />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel} htmlFor="checkInTime">Correct Check-In Time (optional)</label>
              <input id="checkInTime" type="time" className={styles.formInput} value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel} htmlFor="checkOutTime">Correct Check-Out Time (optional)</label>
              <input id="checkOutTime" type="time" className={styles.formInput} value={checkOutTime} onChange={(e) => setCheckOutTime(e.target.value)} />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel} htmlFor="reason">Reason</label>
              <textarea id="reason" className={styles.formTextarea} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Forgot to check in, badge reader was down…" required />
            </div>
            <button type="submit" className={`${styles.actionBtn} ${styles.checkInBtn}`} disabled={submitting}>
              <Send size={18} /> Submit Request
            </button>
          </form>
        </div>

        <div className={styles.card}>
          <h2 className={styles.cardTitle}>
            <Clock3 size={17} /> My Requests
          </h2>
          {loading ? (
            <p className={styles.helperText}>Loading…</p>
          ) : corrections.length === 0 ? (
            <p className={styles.helperText}>You haven't submitted any correction requests yet.</p>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th>Comment</th>
                  </tr>
                </thead>
                <tbody>
                  {corrections.map((c) => (
                    <tr key={c.id}>
                      <td>{c.work_date}</td>
                      <td>{c.reason}</td>
                      <td>
                        <span className={styles.pill} style={{ background: STATUS_PILL[c.status]?.bg, color: STATUS_PILL[c.status]?.fg }}>
                          {c.status}
                        </span>
                      </td>
                      <td>{c.reviewer_comment || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
