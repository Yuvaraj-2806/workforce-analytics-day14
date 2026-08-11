import { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import * as api from '../../services/attendanceApi';
import styles from '../../styles/checkinout.module.css';

export default function Approvals() {
  const { attendanceToken } = useAuth();
  const [pending, setPending] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    if (!attendanceToken) return;
    setLoading(true);
    try {
      const { corrections } = await api.getCorrections(attendanceToken, 'pending');
      setPending(corrections);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load correction requests.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendanceToken]);

  async function decide(id: string, status: 'approved' | 'rejected') {
    if (!attendanceToken) return;
    setBusyId(id);
    try {
      await api.decideCorrection(attendanceToken, id, status, comments[id]);
      setPending((prev) => prev.filter((c) => c.id !== id));
    } catch (err: any) {
      setError(err?.message || 'Failed to record decision. You may not be authorized to review this request.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>
            <ShieldCheck size={24} color="#10b981" /> Correction Approvals
          </h1>
          <p className={styles.subtitle}>
            Review and approve or reject attendance correction requests. Managers only see requests from their own department; HR and Admin see all.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className={`${styles.banner} ${styles.bannerError}`}>
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className={styles.card}>
        {loading ? (
          <p className={styles.helperText}>Loading…</p>
        ) : pending.length === 0 ? (
          <p className={styles.helperText}>No pending correction requests. You're all caught up.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Requested Check-In</th>
                  <th>Requested Check-Out</th>
                  <th>Reason</th>
                  <th>Comment</th>
                  <th>Decision</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((c) => (
                  <tr key={c.id}>
                    <td>{c.work_date}</td>
                    <td>{c.requested_check_in ? new Date(c.requested_check_in).toLocaleTimeString() : '—'}</td>
                    <td>{c.requested_check_out ? new Date(c.requested_check_out).toLocaleTimeString() : '—'}</td>
                    <td>{c.reason}</td>
                    <td>
                      <input
                        className={styles.formInput}
                        placeholder="Optional comment"
                        value={comments[c.id] || ''}
                        onChange={(e) => setComments((prev) => ({ ...prev, [c.id]: e.target.value }))}
                      />
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className={`${styles.smallBtn} ${styles.approveBtn}`} disabled={busyId === c.id} onClick={() => decide(c.id, 'approved')}>
                          <CheckCircle2 size={14} /> Approve
                        </button>
                        <button className={`${styles.smallBtn} ${styles.rejectBtn}`} disabled={busyId === c.id} onClick={() => decide(c.id, 'rejected')}>
                          <XCircle size={14} /> Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
