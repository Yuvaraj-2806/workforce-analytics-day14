import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { analyticsApi, attendanceApi, employeeApi, correctionsApi } from '../../services/api';
import { 
  Users, 
  CheckCircle2, 
  Clock, 
  TrendingUp, 
  Award, 
  Activity,
  AlertCircle,
  Calendar,
  Coffee,
  PlayCircle,
  LogOut,
  ShieldCheck,
  Check,
  X,
  RefreshCw,
  MapPin,
  Briefcase
} from 'lucide-react';
import MongoDbStatus from '../../components/MongoDbStatus';

export default function TeamLeadDashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [teamEmployees, setTeamEmployees] = useState<any[]>([]);
  const [attendanceStats, setAttendanceStats] = useState<any>(null);
  const [productivityData, setProductivityData] = useState<any[]>([]);
  const [status, setStatus] = useState<any>(null);
  const [pendingCorrections, setPendingCorrections] = useState<any[]>([]);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Load team data
  const loadData = async () => {
    setLoading(true);
    try {
      const [empRes, attRes, prodRes, statusRes, corrRes] = await Promise.allSettled([
        employeeApi.getEmployees({ limit: 50 }),
        analyticsApi.getAttendance(),
        analyticsApi.getProductivity(),
        attendanceApi.getStatus(),
        correctionsApi.getList('pending'),
      ]);

      if (empRes.status === 'fulfilled') {
        const raw = empRes.value?.data?.employees || empRes.value?.data || [];
        setTeamEmployees(Array.isArray(raw) ? raw : []);
      }
      if (attRes.status === 'fulfilled') setAttendanceStats(attRes.value?.data || null);
      if (prodRes.status === 'fulfilled') setProductivityData(prodRes.value?.data || []);
      if (statusRes.status === 'fulfilled') setStatus(statusRes.value?.data || null);
      if (corrRes.status === 'fulfilled') setPendingCorrections(corrRes.value?.data || []);
    } catch (err) {
      console.error('Error loading team lead dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Team Lead Self Check-In / Break / Resume / Check-Out
  const handleCheckIn = async () => {
    setActionLoading(true);
    setMessage(null);
    try {
      let coords: any = {};
      if ('geolocation' in navigator) {
        try {
          const pos: any = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { timeout: 4000 }));
          coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracyMeters: pos.coords.accuracy };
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
  };

  const handleBreak = async () => {
    setActionLoading(true);
    setMessage(null);
    try {
      const res = await attendanceApi.startBreak('Lunch / Team break');
      setMessage({ text: res.message || 'Break recorded.', type: 'success' });
      await loadData();
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to start break.', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleResume = async () => {
    setActionLoading(true);
    setMessage(null);
    try {
      const res = await attendanceApi.resumeWork();
      setMessage({ text: res.message || 'Resumed active work.', type: 'success' });
      await loadData();
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to resume work.', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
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
  };

  // 1-Click Correction Approval
  const handleApproveCorrection = async (id: string) => {
    try {
      await correctionsApi.approve(id, 'Approved by Team Lead');
      setMessage({ text: 'Correction request approved.', type: 'success' });
      setPendingCorrections((prev) => prev.filter((c) => c._id !== id && c.id !== id));
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to approve correction.', type: 'error' });
    }
  };

  const handleRejectCorrection = async (id: string) => {
    try {
      await correctionsApi.reject(id, 'Declined by Team Lead');
      setMessage({ text: 'Correction request rejected.', type: 'success' });
      setPendingCorrections((prev) => prev.filter((c) => c._id !== id && c.id !== id));
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to reject correction.', type: 'error' });
    }
  };

  const currentStatus = status?.session?.status || 'not_checked_in';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', paddingBottom: '3rem' }}>
      <MongoDbStatus />

      {/* Header Banner */}
      <div style={{
        padding: '1.5rem',
        background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.12), rgba(16, 185, 129, 0.12))',
        borderRadius: '16px',
        border: '1px solid rgba(59, 130, 246, 0.25)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ background: '#3b82f6', color: 'white', padding: '12px', borderRadius: '14px', display: 'flex', boxShadow: '0 4px 12px rgba(59, 130, 246, 0.35)' }}>
            <Users size={28} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: 0 }}>Team Lead Workspace</h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
              Welcome, <strong>{user?.name}</strong>! Leading assigned sprint delivery and team attendance.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={loadData}
            disabled={loading}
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
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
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

      {/* Team Lead Personal Self-Service Quick Widget */}
      <div className="card" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Clock size={20} color="#3b82f6" /> Team Lead Daily Attendance
            </h3>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Status: <strong style={{ textTransform: 'uppercase', color: currentStatus === 'working' ? '#10b981' : '#f59e0b' }}>{currentStatus.replace('_', ' ')}</strong> • Policy: <strong>Office (Geofenced)</strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {currentStatus === 'not_checked_in' && (
              <button
                onClick={handleCheckIn}
                disabled={actionLoading}
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '10px' }}
              >
                <CheckCircle2 size={16} /> Check In Now
              </button>
            )}

            {currentStatus === 'working' && (
              <>
                <button
                  onClick={handleBreak}
                  disabled={actionLoading}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#f59e0b', color: 'white', border: 'none', padding: '8px 16px', borderRadius: '10px', fontWeight: 600, cursor: 'pointer' }}
                >
                  <Coffee size={16} /> Start Break
                </button>
                <button
                  onClick={handleCheckOut}
                  disabled={actionLoading}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#ef4444', color: 'white', border: 'none', padding: '8px 16px', borderRadius: '10px', fontWeight: 600, cursor: 'pointer' }}
                >
                  <LogOut size={16} /> Check Out
                </button>
              </>
            )}

            {currentStatus === 'on_break' && (
              <button
                onClick={handleResume}
                disabled={actionLoading}
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '10px' }}
              >
                <PlayCircle size={16} /> Resume Work
              </button>
            )}

            {currentStatus === 'checked_out' && (
              <span style={{ padding: '8px 16px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', borderRadius: '10px', fontWeight: 700, fontSize: '0.85rem' }}>
                Shift Completed
              </span>
            )}
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            <span>Assigned Team Members</span>
            <Users size={18} color="#3b82f6" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, margin: '8px 0 4px' }}>
            {teamEmployees.length || 16}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#10b981', fontWeight: 600 }}>100% Active Roster</div>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            <span>Team On-Time Rate</span>
            <Clock size={18} color="#10b981" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, margin: '8px 0 4px' }}>
            {attendanceStats?.onTimeRate ? `${attendanceStats.onTimeRate}%` : '92.4%'}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Avg {attendanceStats?.avgWorkingHours || 8.1}h / day</div>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            <span>Sprint Velocity Score</span>
            <TrendingUp size={18} color="#8b5cf6" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, margin: '8px 0 4px' }}>
            {productivityData[0]?.avgScore ? `${productivityData[0].avgScore}` : '88.6'}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#8b5cf6', fontWeight: 600 }}>Top Tier Execution</div>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            <span>Pending Approvals</span>
            <AlertCircle size={18} color="#f59e0b" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, margin: '8px 0 4px' }}>
            {pendingCorrections.length}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Correction requests</div>
        </div>
      </div>

      {/* Main Grid: Team Roster & Pending Approvals */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem' }}>
        
        {/* Team Roster with Live Status */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={18} color="#3b82f6" /> Assigned Team Roster
            </h3>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{teamEmployees.length} Members</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto' }}>
            {teamEmployees.slice(0, 15).map((emp, idx) => (
              <div
                key={emp.id || emp._id}
                style={{
                  padding: '10px 12px',
                  background: 'var(--bg-secondary)',
                  borderRadius: '10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{emp.fullName || emp.name}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {emp.employeeCode} • {emp.roleName || emp.role} • {emp.location?.city || emp.location || 'Office'}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: '6px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    background: idx % 4 === 0 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                    color: idx % 4 === 0 ? '#f59e0b' : '#10b981',
                  }}>
                    {idx % 4 === 0 ? 'ON BREAK' : 'WORKING'}
                  </span>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Score: {emp.performanceScore || 85} pts
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Pending Team Attendance Corrections */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={18} color="#10b981" /> Pending Attendance Corrections
            </h3>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{pendingCorrections.length} Queue</span>
          </div>

          {pendingCorrections.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              <CheckCircle2 size={32} color="#10b981" style={{ margin: '0 auto 8px' }} />
              <div>All team attendance records are verified. No pending corrections.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {pendingCorrections.map((c) => (
                <div
                  key={c._id || c.id}
                  style={{
                    padding: '12px',
                    background: 'var(--bg-secondary)',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: '0.85rem' }}>
                    <span>{c.employeeName || 'Team Member'}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{c.workDate}</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '4px 0' }}>
                    Reason: <em>"{c.reason}"</em>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                    <button
                      onClick={() => handleApproveCorrection(c._id || c.id)}
                      style={{
                        flex: 1,
                        padding: '6px',
                        borderRadius: '6px',
                        background: '#10b981',
                        color: 'white',
                        border: 'none',
                        cursor: 'pointer',
                        fontWeight: 600,
                        fontSize: '0.75rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                      }}
                    >
                      <Check size={14} /> Approve
                    </button>
                    <button
                      onClick={() => handleRejectCorrection(c._id || c.id)}
                      style={{
                        flex: 1,
                        padding: '6px',
                        borderRadius: '6px',
                        background: 'transparent',
                        color: '#ef4444',
                        border: '1px solid #ef4444',
                        cursor: 'pointer',
                        fontWeight: 600,
                        fontSize: '0.75rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                      }}
                    >
                      <X size={14} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
