import { useEffect, useState } from 'react';
import { BarChart3, Download, Radio, Search } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useAuth } from '../../contexts/AuthContext';
import * as api from '../../services/attendanceApi';
import { useAttendanceSocket } from '../../hooks/useAttendanceSocket';
import styles from '../../styles/checkinout.module.css';

const PAGE_SIZE = 10;

export default function AttendanceInsights() {
  const { user, attendanceToken } = useAuth();
  const { lastStatusEvent } = useAttendanceSocket(attendanceToken);
  const isHrOrAdmin = user?.role === 'HR' || user?.role === 'Admin';

  const [live, setLive] = useState<any[]>([]);
  const [summary, setSummary] = useState<{ period: string; buckets: any[] }>({ period: 'daily', buckets: [] });
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadLive() {
    if (!attendanceToken) return;
    try {
      const { employees } = await api.getLiveStatus(attendanceToken);
      setLive(employees);
    } catch {
      /* non-fatal; the board just stays empty */
    }
  }

  async function loadSummary() {
    if (!attendanceToken) return;
    try {
      const data = await api.getSummary(attendanceToken, period);
      setSummary(data);
    } catch {
      /* chart stays empty */
    }
  }

  async function loadRows() {
    if (!attendanceToken) return;
    setLoading(true);
    try {
      const params: Record<string, string> = { limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) };
      if (search) params.search = search;
      if (status) params.status = status;
      const data = isHrOrAdmin ? await api.getAllSessions(attendanceToken, params) : await api.getTeamSessions(attendanceToken, params);
      setRows(data.sessions);
      setTotal(data.total);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load attendance records.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLive();
    loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendanceToken, period]);

  useEffect(() => {
    loadRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendanceToken, page, search, status]);

  // Real-time: whenever the server pushes a status change, refresh the live board.
  useEffect(() => {
    if (lastStatusEvent) loadLive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastStatusEvent]);

  async function handleExport() {
    if (!attendanceToken) return;
    try {
      await api.exportCsv(attendanceToken, {});
    } catch (err: any) {
      setError(err?.message || 'Export failed.');
    }
  }

  const chartData = summary.buckets.map((b) => ({
    name: b.bucket,
    sessions: b.total_sessions,
    late: b.late_count,
    overtime: b.overtime_count,
  }));

  return (
    <div className={styles.wrapper}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>
            <BarChart3 size={24} color="#10b981" /> Attendance Dashboard
          </h1>
          <p className={styles.subtitle}>Real-time employee status, trends, and authorized attendance records{isHrOrAdmin ? ' across the organization' : ' for your department'}.</p>
        </div>
        <button className={`${styles.actionBtn} ${styles.checkInBtn}`} style={{ width: 'auto' }} onClick={handleExport}>
          <Download size={16} /> Export CSV
        </button>
      </div>

      {error && (
        <div role="alert" className={`${styles.banner} ${styles.bannerError}`}>
          <span>{error}</span>
        </div>
      )}

      <div className={styles.card}>
        <h2 className={styles.cardTitle}>
          <Radio size={16} /> Live Status ({live.length} active now)
        </h2>
        {live.length === 0 ? (
          <p className={styles.helperText}>No one is currently checked in.</p>
        ) : (
          <div className={styles.liveGrid}>
            {live.map((e) => (
              <div key={e.userId} className={styles.liveCard}>
                <div className={styles.liveCardName}>{e.name}</div>
                <div className={styles.liveCardMeta}>{e.department} · {e.status.replace('_', ' ')}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={styles.card}>
        <div className={styles.headerRow} style={{ marginBottom: 8 }}>
          <h2 className={styles.cardTitle}>Trends</h2>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button key={p} className={styles.smallBtn} style={period === p ? { background: 'var(--color-primary, #10b981)', color: '#fff' } : {}} onClick={() => setPeriod(p)}>
                {p}
              </button>
            ))}
          </div>
        </div>
        <div style={{ width: '100%', height: 260 }}>
          <ResponsiveContainer>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="name" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Bar dataKey="sessions" fill="#10b981" name="Sessions" />
              <Bar dataKey="late" fill="#f59e0b" name="Late" />
              <Bar dataKey="overtime" fill="#3b82f6" name="Overtime" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className={styles.card}>
        <h2 className={styles.cardTitle}>Attendance Records</h2>
        <div className={styles.filterRow}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 10, opacity: 0.5 }} />
            <input
              className={styles.formInput}
              style={{ paddingLeft: 30 }}
              placeholder="Search by name…"
              value={search}
              onChange={(e) => { setPage(0); setSearch(e.target.value); }}
            />
          </div>
          <select className={styles.formSelect} value={status} onChange={(e) => { setPage(0); setStatus(e.target.value); }}>
            <option value="">All statuses</option>
            <option value="checked_in">Checked In</option>
            <option value="on_break">On Break</option>
            <option value="working">Working</option>
            <option value="checked_out">Checked Out</option>
          </select>
        </div>
        {loading ? (
          <p className={styles.helperText}>Loading…</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Working Hours</th>
                  <th>Late</th>
                  <th>Overtime</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.workDate}</td>
                    <td>{r.employeeName}</td>
                    <td>{r.department}</td>
                    <td>{r.status.replace('_', ' ')}</td>
                    <td>{r.workingSeconds != null ? `${(r.workingSeconds / 3600).toFixed(1)}h` : '—'}</td>
                    <td>{r.isLate ? `${r.lateMinutes}m` : '—'}</td>
                    <td>{r.overtimeSeconds ? `${Math.round(r.overtimeSeconds / 60)}m` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className={styles.pagerRow}>
          <span>{total} total records</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className={styles.smallBtn} disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</button>
            <button className={styles.smallBtn} disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}
