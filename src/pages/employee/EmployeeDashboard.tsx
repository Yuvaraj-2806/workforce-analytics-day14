import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { attendanceApi, correctionsApi, analyticsApi } from '../../services/api';
import { 
  Clock, 
  CheckCircle2, 
  Coffee, 
  PlayCircle, 
  LogOut, 
  MapPin, 
  Calendar, 
  Award,
  AlertTriangle,
  FileEdit,
  Wifi,
  WifiOff,
  Check,
  X,
  RefreshCw,
  Send,
  Briefcase
} from 'lucide-react';
import MongoDbStatus from '../../components/MongoDbStatus';

export default function EmployeeDashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [statusData, setStatusData] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // Correction Modal State
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [correctionForm, setCorrectionForm] = useState({
    workDate: new Date().toISOString().split('T')[0],
    requestedCheckIn: '09:00',
    requestedCheckOut: '18:00',
    reason: '',
  });

  // Personal sprint tasks
  const [tasks, setTasks] = useState([
    { id: '1', title: 'Implement React Query Cache Invalidation', priority: 'high', status: 'in_progress', dueDate: 'Today' },
    { id: '2', title: 'Unit Tests for Geofence Haversine Calculations', priority: 'medium', status: 'todo', dueDate: 'Tomorrow' },
    { id: '3', title: 'Review MongoDB Aggregation Pipeline Queries', priority: 'low', status: 'done', dueDate: 'Completed' },
  ]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [st, hist] = await Promise.allSettled([
        attendanceApi.getStatus(),
        attendanceApi.getHistory({ limit: 14 }),
      ]);
      if (st.status === 'fulfilled') setStatusData(st.value?.data || null);
      if (hist.status === 'fulfilled') {
        const raw = hist.value?.data?.records || hist.value?.data || [];
        setHistory(Array.isArray(raw) ? raw : []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleCheckIn() {
    setActionLoading(true);
    setMessage(null);
    try {
      let coords: any = {};
      if ('geolocation' in navigator) {
        try {
          const pos: any = await new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
          });
          coords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
          };
        } catch {
          coords = { permissionDenied: true };
        }
      }
      const res = await attendanceApi.checkIn(coords);
      setMessage({ text: res.message || 'Checked in successfully!', type: 'success' });
      await loadData();
    } catch (err: any) {
      setMessage({ text: err.message || 'Check-in failed.', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleBreak() {
    setActionLoading(true);
    setMessage(null);
    try {
      const res = await attendanceApi.startBreak('Lunch / Rest break');
      setMessage({ text: res.message || 'Break started.', type: 'success' });
      await loadData();
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to start break.', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleResume() {
    setActionLoading(true);
    setMessage(null);
    try {
      const res = await attendanceApi.resumeWork();
      setMessage({ text: res.message || 'Resumed work.', type: 'success' });
      await loadData();
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to resume work.', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCheckOut() {
    setActionLoading(true);
    setMessage(null);
    try {
      const res = await attendanceApi.checkOut();
      setMessage({ text: res.message || 'Checked out successfully.', type: 'success' });
      await loadData();
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to check out.', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  }

  async function submitCorrection(e: React.FormEvent) {
    e.preventDefault();
    try {
      await correctionsApi.submit(correctionForm);
      setMessage({ text: 'Correction request submitted for manager approval.', type: 'success' });
      setShowCorrectionModal(false);
      setCorrectionForm({
        workDate: new Date().toISOString().split('T')[0],
        requestedCheckIn: '09:00',
        requestedCheckOut: '18:00',
        reason: '',
      });
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to submit correction.', type: 'error' });
    }
  }

  const toggleTaskStatus = (id: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, status: t.status === 'done' ? 'todo' : t.status === 'todo' ? 'in_progress' : 'done' }
          : t
      )
    );
  };

  const currentStatus = statusData?.session?.status || 'not_checked_in';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', paddingBottom: '3rem' }}>
      <MongoDbStatus />

      {/* Header Banner */}
      <div style={{
        padding: '1.5rem',
        background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.12), rgba(16, 185, 129, 0.12))',
        borderRadius: '16px',
        border: '1px solid rgba(99, 102, 241, 0.25)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ background: '#6366f1', color: 'white', padding: '12px', borderRadius: '14px', display: 'flex', boxShadow: '0 4px 12px rgba(99, 102, 241, 0.35)' }}>
            <Award size={28} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: 0 }}>Employee Self-Service Portal</h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
              Welcome back, <strong>{user?.name}</strong> • Software Engineering Team
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            background: isOnline ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
            color: isOnline ? '#10b981' : '#ef4444',
            padding: '6px 12px',
            borderRadius: '8px',
            fontSize: '0.8rem',
            fontWeight: 700,
          }}>
            {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
            {isOnline ? 'Online (Atlas Connected)' : 'Offline (IndexedDB Enqueued)'}
          </div>

          <button
            onClick={() => setShowCorrectionModal(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              padding: '8px 14px',
              borderRadius: '10px',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.85rem',
            }}
          >
            <FileEdit size={14} /> Request Correction
          </button>
        </div>
      </div>

      {message && (
        <div style={{
          padding: '1rem',
          borderRadius: '10px',
          background: message.type === 'success' ? '#dcfce7' : '#fee2e2',
          color: message.type === 'success' ? '#166534' : '#991b1b',
          border: `1px solid ${message.type === 'success' ? '#86efac' : '#fca5a5'}`,
          fontWeight: 600,
        }}>
          {message.text}
        </div>
      )}

      {/* Main Action Widget */}
      <div className="card" style={{ padding: '1.5rem', background: 'var(--bg-card)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Clock color="#6366f1" size={22} /> Daily Attendance Telemetry
            </h2>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Policy: <strong>Office (Geofenced: 300m)</strong> • Shift: <strong>09:00 - 18:00 (Regular)</strong>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Live Status:</span>
            <span style={{
              padding: '4px 12px',
              borderRadius: '20px',
              fontSize: '0.85rem',
              fontWeight: 700,
              background: currentStatus === 'working' ? 'rgba(16, 185, 129, 0.15)' : currentStatus === 'on_break' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(100, 116, 139, 0.15)',
              color: currentStatus === 'working' ? '#10b981' : currentStatus === 'on_break' ? '#f59e0b' : 'var(--text-secondary)',
              textTransform: 'uppercase',
            }}>
              {currentStatus.replace('_', ' ')}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          {currentStatus === 'not_checked_in' && (
            <button
              onClick={handleCheckIn}
              disabled={actionLoading}
              className="btn btn-primary"
              style={{ flex: 1, minWidth: '180px', padding: '12px', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', borderRadius: '12px' }}
            >
              <CheckCircle2 size={20} /> Check In (Office)
            </button>
          )}

          {currentStatus === 'working' && (
            <>
              <button
                onClick={handleBreak}
                disabled={actionLoading}
                style={{ flex: 1, minWidth: '160px', padding: '12px', background: '#f59e0b', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <Coffee size={20} /> Start Break
              </button>
              <button
                onClick={handleCheckOut}
                disabled={actionLoading}
                style={{ flex: 1, minWidth: '160px', padding: '12px', background: '#ef4444', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <LogOut size={20} /> Complete Shift & Check Out
              </button>
            </>
          )}

          {currentStatus === 'on_break' && (
            <button
              onClick={handleResume}
              disabled={actionLoading}
              className="btn btn-primary"
              style={{ flex: 1, minWidth: '180px', padding: '12px', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', borderRadius: '12px' }}
            >
              <PlayCircle size={20} /> Resume Working
            </button>
          )}

          {currentStatus === 'checked_out' && (
            <div style={{ flex: 1, padding: '12px', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid #10b981', borderRadius: '12px', textAlign: 'center', color: '#10b981', fontWeight: 700 }}>
              ✓ Shift Complete for Today! You are all set.
            </div>
          )}
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Monthly On-Time Rate</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, margin: '6px 0 2px', color: '#10b981' }}>96.5%</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>19 of 20 days on time</div>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Performance Rating</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, margin: '6px 0 2px', color: '#6366f1' }}>4.8 ★</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Q2 Performance Evaluation</div>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Training Completion</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, margin: '6px 0 2px', color: '#8b5cf6' }}>92%</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Security & Cloud Certified</div>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Leave Balance</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, margin: '6px 0 2px', color: '#f59e0b' }}>14 Days</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Annual + Casual Leaves</div>
        </div>
      </div>

      {/* Grid: Sprint Tasks & Attendance History */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem' }}>

        {/* Assigned Sprint Tasks */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Briefcase size={18} color="#6366f1" /> Assigned Sprint Deliverables
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Active Sprint</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {tasks.map((t) => (
              <div
                key={t.id}
                onClick={() => toggleTaskStatus(t.id)}
                style={{
                  padding: '10px 12px',
                  background: 'var(--bg-secondary)',
                  borderRadius: '10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                  border: t.status === 'done' ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--border-color)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{
                    width: '20px',
                    height: '20px',
                    borderRadius: '50%',
                    border: t.status === 'done' ? '2px solid #10b981' : '2px solid var(--border-color)',
                    background: t.status === 'done' ? '#10b981' : 'transparent',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'white',
                  }}>
                    {t.status === 'done' && <Check size={12} />}
                  </div>
                  <div>
                    <div style={{
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      textDecoration: t.status === 'done' ? 'line-through' : 'none',
                      color: t.status === 'done' ? 'var(--text-secondary)' : 'var(--text-primary)',
                    }}>
                      {t.title}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Due: {t.dueDate}</div>
                  </div>
                </div>

                <span style={{
                  padding: '2px 8px',
                  borderRadius: '6px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  background: t.status === 'done' ? 'rgba(16, 185, 129, 0.15)' : t.status === 'in_progress' ? 'rgba(99, 102, 241, 0.15)' : 'rgba(100, 116, 139, 0.15)',
                  color: t.status === 'done' ? '#10b981' : t.status === 'in_progress' ? '#6366f1' : 'var(--text-secondary)',
                  textTransform: 'uppercase',
                }}>
                  {t.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Attendance History */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calendar size={18} color="#10b981" /> Recent Attendance History
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Past 14 Days</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '360px', overflowY: 'auto' }}>
            {history.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                No past records found.
              </div>
            ) : (
              history.map((h, i) => (
                <div
                  key={h._id || i}
                  style={{
                    padding: '8px 12px',
                    background: 'var(--bg-secondary)',
                    borderRadius: '8px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{h.workDate || '2026-08-01'}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                      In: {h.checkInTime ? new Date(h.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '09:00 AM'} • Out: {h.checkOutTime ? new Date(h.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '06:00 PM'}
                    </div>
                  </div>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: '6px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    background: h.isLate ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                    color: h.isLate ? '#f59e0b' : '#10b981',
                  }}>
                    {h.isLate ? `LATE (${h.lateMinutes}m)` : 'ON TIME'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      {/* Attendance Correction Modal */}
      {showCorrectionModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          background: 'rgba(0,0,0,0.5)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
        }}>
          <div style={{
            background: 'var(--bg-card)',
            borderRadius: '16px',
            padding: '1.5rem',
            maxWidth: '480px',
            width: '100%',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>Request Attendance Correction</h3>
              <button onClick={() => setShowCorrectionModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={submitCorrection} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Work Date</label>
                <input
                  type="date"
                  value={correctionForm.workDate}
                  onChange={(e) => setCorrectionForm({ ...correctionForm, workDate: e.target.value })}
                  required
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Actual Check-In</label>
                  <input
                    type="time"
                    value={correctionForm.requestedCheckIn}
                    onChange={(e) => setCorrectionForm({ ...correctionForm, requestedCheckIn: e.target.value })}
                    required
                    style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Actual Check-Out</label>
                  <input
                    type="time"
                    value={correctionForm.requestedCheckOut}
                    onChange={(e) => setCorrectionForm({ ...correctionForm, requestedCheckOut: e.target.value })}
                    required
                    style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Reason for Correction</label>
                <textarea
                  value={correctionForm.reason}
                  onChange={(e) => setCorrectionForm({ ...correctionForm, reason: e.target.value })}
                  placeholder="e.g. Card reader was offline, was at client site..."
                  required
                  rows={3}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button
                  type="button"
                  onClick={() => setShowCorrectionModal(false)}
                  style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'transparent', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '8px 16px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Send size={14} /> Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
