import { useState, useEffect } from 'react';
import {
  Users,
  ShieldAlert,
  Award,
  Zap,
  TrendingUp,
  Briefcase,
  Layers,
  Calendar,
  X,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { analyticsApi, employeeApi } from '../../services/api';
import MongoDbStatus from '../../components/MongoDbStatus';

export default function WorkforceAnalyticsHub() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Analytics states
  const [rolesData, setRolesData] = useState<any[]>([]);
  const [statusData, setStatusData] = useState<{ employmentTypes: any[]; workModes: any[] }>({ employmentTypes: [], workModes: [] });
  const [riskData, setRiskData] = useState<{ departmentRiskMatrix: any[]; topHighRiskEmployees: any[] }>({ departmentRiskMatrix: [], topHighRiskEmployees: [] });
  const [skillGapData, setSkillGapData] = useState<any[]>([]);
  const [teamProdData, setTeamProdData] = useState<any[]>([]);
  const [perfTrends, setPerfTrends] = useState<any[]>([]);
  const [workloadData, setWorkloadData] = useState<{ taskStatuses: any[]; taskPriorities: any[] }>({ taskStatuses: [], taskPriorities: [] });
  const [attendanceTrends, setAttendanceTrends] = useState<any[]>([]);

  // Interactive Drill-Down Drawer State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drillDownTitle, setDrillDownTitle] = useState('');
  const [drillDownFilter, setDrillDownFilter] = useState<Record<string, any>>({});
  const [drillDownEmployees, setDrillDownEmployees] = useState<any[]>([]);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerSearch, setDrawerSearch] = useState('');

  const loadAllAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        rolesRes,
        statusRes,
        riskRes,
        skillRes,
        teamRes,
        perfRes,
        workloadRes,
        attTrendsRes,
      ] = await Promise.all([
        analyticsApi.getRoles(),
        analyticsApi.getEmploymentStatus(),
        analyticsApi.getRisk(),
        analyticsApi.getSkillGap(),
        analyticsApi.getTeamProductivity(),
        analyticsApi.getPerformanceTrends(),
        analyticsApi.getWorkload(),
        analyticsApi.getAttendanceTrends(),
      ]);

      if (rolesRes.data) setRolesData(rolesRes.data);
      if (statusRes.data) setStatusData(statusRes.data);
      if (riskRes.data) setRiskData(riskRes.data);
      if (skillRes.data) setSkillGapData(skillRes.data);
      if (teamRes.data) setTeamProdData(teamRes.data);
      if (perfRes.data) setPerfTrends(perfRes.data);
      if (workloadRes.data) setWorkloadData(workloadRes.data);
      if (attTrendsRes.data) setAttendanceTrends(attTrendsRes.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load workforce analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllAnalytics();
  }, []);

  const openDrillDown = async (title: string, filterParams: Record<string, any>) => {
    setDrillDownTitle(title);
    setDrillDownFilter(filterParams);
    setDrawerOpen(true);
    setDrawerLoading(true);
    try {
      const res = await employeeApi.getEmployees(filterParams);
      setDrillDownEmployees(res.data?.employees || []);
    } catch (err) {
      console.error('Failed to load drill down records:', err);
    } finally {
      setDrawerLoading(false);
    }
  };

  const filteredEmployees = drillDownEmployees.filter(
    (e) =>
      e.fullName?.toLowerCase().includes(drawerSearch.toLowerCase()) ||
      e.employeeCode?.toLowerCase().includes(drawerSearch.toLowerCase()) ||
      e.roleName?.toLowerCase().includes(drawerSearch.toLowerCase())
  );

  return (
    <div style={{ paddingBottom: '3rem' }}>
      <MongoDbStatus />

      {/* Header Banner */}
      <div style={{
        padding: '1.5rem',
        background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.12), rgba(168, 85, 247, 0.12))',
        borderRadius: '16px',
        border: '1px solid rgba(99, 102, 241, 0.25)',
        marginBottom: '1.5rem',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
      }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <TrendingUp color="#6366f1" /> Comprehensive Workforce Analytics Hub
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            12-Month Longitudinal Telemetry • 250 Employees • Skills Matrix • Attrition Risk • Team Velocity
          </p>
        </div>

        <button
          onClick={loadAllAnalytics}
          disabled={loading}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            padding: '8px 16px',
            borderRadius: '10px',
            cursor: 'pointer',
            fontWeight: 600,
          }}
        >
          <RefreshCw size={16} className={loading ? 'spin' : ''} /> Refresh Telemetry
        </button>
      </div>

      {error && (
        <div style={{ padding: '1rem', background: '#fee2e2', color: '#dc2626', borderRadius: '10px', marginBottom: '1.5rem' }}>
          <strong>Error loading analytics:</strong> {error}
        </div>
      )}

      {/* Grid of Analytics Modules */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem' }}>

        {/* 1. 12-Month Attendance & Absenteeism Trend */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calendar size={18} color="#3b82f6" /> 12-Month Attendance & On-Time Rate
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>7,396 records</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {attendanceTrends.map((m) => (
              <div
                key={m.month}
                onClick={() => openDrillDown(`Attendance Roster (${m.month})`, {})}
                style={{
                  padding: '8px 12px',
                  background: 'var(--bg-secondary)',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  transition: 'transform 0.15s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.transform = 'translateX(4px)')}
                onMouseLeave={(e) => (e.currentTarget.style.transform = 'none')}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>
                  <span>{m.month}</span>
                  <span style={{ color: m.onTimePercent >= 85 ? '#10b981' : '#f59e0b' }}>{m.onTimePercent}% On-Time</span>
                </div>
                <div style={{ height: '6px', background: 'rgba(0,0,0,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: `${m.onTimePercent}%`, height: '100%', background: m.onTimePercent >= 85 ? '#10b981' : '#f59e0b', borderRadius: '3px' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  <span>Avg {m.avgWorkingHours}h / day</span>
                  <span>{m.totalOvertimeHours}h OT logged</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Role Distribution & Salary Breakdown */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={18} color="#6366f1" /> Role Distribution & Compensation
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>250 Employees</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '380px', overflowY: 'auto' }}>
            {rolesData.map((r) => (
              <div
                key={r.roleName}
                onClick={() => openDrillDown(`Employees with Role: ${r.roleName}`, { search: r.roleName })}
                style={{
                  padding: '10px 12px',
                  background: 'var(--bg-secondary)',
                  borderRadius: '8px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{r.roleName}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    Avg Exp: {r.avgExperience} yrs • {r.highRiskCount > 0 ? <span style={{ color: '#ef4444' }}>{r.highRiskCount} high risk</span> : '0 high risk'}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#6366f1', padding: '2px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700 }}>
                    {r.count} staff
                  </span>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, marginTop: '2px' }}>
                    ${(r.avgSalary / 1000).toFixed(0)}k/yr
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Attrition & Burnout Risk Distribution */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldAlert size={18} color="#ef4444" /> Attrition & Burnout Risk Matrix
            </h3>
            <span style={{ fontSize: '0.75rem', color: '#ef4444', fontWeight: 600 }}>Action Required</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {riskData.departmentRiskMatrix.map((d) => (
              <div
                key={d._id}
                onClick={() => openDrillDown(`High Risk Staff in ${d._id}`, { departmentId: d._id, riskLevel: 'high' })}
                style={{ padding: '8px 12px', background: 'var(--bg-secondary)', borderRadius: '8px', cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>
                  <span>{d._id}</span>
                  <span style={{ color: d.highRisk > 0 ? '#ef4444' : '#10b981', fontSize: '0.78rem' }}>
                    {d.highRisk} High Risk / {d.total} Total
                  </span>
                </div>
                <div style={{ display: 'flex', height: '8px', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${(d.lowRisk / d.total) * 100}%`, background: '#10b981' }} title="Low Risk" />
                  <div style={{ width: `${(d.mediumRisk / d.total) * 100}%`, background: '#f59e0b' }} title="Medium Risk" />
                  <div style={{ width: `${(d.highRisk / d.total) * 100}%`, background: '#ef4444' }} title="High Risk" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 4. Skills Coverage & Gap Matrix */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Award size={18} color="#f59e0b" /> Skill-Gap & Competency Coverage
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>13 Skills • 1,120 Endorsements</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '10px' }}>
            {skillGapData.map((s) => (
              <div
                key={s.skillName}
                onClick={() => openDrillDown(`Employees proficient in ${s.skillName}`, {})}
                style={{
                  padding: '10px',
                  background: 'var(--bg-secondary)',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{s.skillName}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>{s.category}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: 600 }}>
                  <span>{s.coveragePercent}% Coverage</span>
                  <span style={{ color: '#10b981' }}>{s.totalCertified} certs</span>
                </div>
                <div style={{ height: '4px', background: 'rgba(0,0,0,0.1)', borderRadius: '2px', overflow: 'hidden', marginTop: '4px' }}>
                  <div style={{ width: `${Math.min(100, s.coveragePercent * 2)}%`, height: '100%', background: '#6366f1' }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 5. Team Productivity & Velocity Rankings */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Zap size={18} color="#8b5cf6" /> 16 Operational Teams Velocity
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Leaderboard</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto' }}>
            {teamProdData.map((t, idx) => (
              <div
                key={t.teamCode}
                onClick={() => openDrillDown(`Team Roster: ${t.teamName}`, {})}
                style={{
                  padding: '8px 12px',
                  background: 'var(--bg-secondary)',
                  borderRadius: '8px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{
                    width: '24px',
                    height: '24px',
                    borderRadius: '50%',
                    background: idx < 3 ? '#8b5cf6' : 'var(--border-color)',
                    color: idx < 3 ? 'white' : 'var(--text-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                  }}>
                    {idx + 1}
                  </span>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{t.teamName}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{t.departmentName} • {t.memberCount} members</div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 700, color: '#8b5cf6', fontSize: '0.88rem' }}>{t.avgPerformanceScore} pts</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{t.avgTraining}% training</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 6. 4-Quarter Performance Trajectory */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <TrendingUp size={18} color="#10b981" /> 4-Quarter Performance Trajectory
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>1,000 Evaluations</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
            {perfTrends.map((q) => (
              <div
                key={q.period}
                onClick={() => openDrillDown(`Evaluations for ${q.period}`, {})}
                style={{
                  padding: '12px',
                  background: 'var(--bg-secondary)',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#10b981' }}>{q.period}</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, margin: '4px 0' }}>{q.avgScore} / 100</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  Rating: ★ {q.avgRating} • {q.goalsCompletedAvg}/5 Goals
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 7. Workload & Sprint Task Capacity */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Briefcase size={18} color="#ec4899" /> Sprint Tasks & Workload Capacity
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>150 Sprint Tasks</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>Task Status Breakdown</div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {workloadData.taskStatuses.map((s) => (
                  <div
                    key={s.status}
                    onClick={() => openDrillDown(`Sprint Tasks (${s.status})`, {})}
                    style={{
                      padding: '6px 12px',
                      background: 'var(--bg-secondary)',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ textTransform: 'capitalize' }}>{s.status.replace('_', ' ')}:</span>{' '}
                    <strong style={{ color: '#ec4899' }}>{s.count}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>Priority Allocation</div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {workloadData.taskPriorities.map((p) => (
                  <div
                    key={p.priority}
                    style={{
                      padding: '6px 12px',
                      background: 'var(--bg-secondary)',
                      borderRadius: '8px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ textTransform: 'capitalize' }}>{p.priority}:</span> <strong>{p.count}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 8. Employment Status & Work Modes */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={18} color="#06b6d4" /> Employment Status & Work Modes
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Distribution</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>Contract Types</div>
              <div style={{ display: 'flex', gap: '8px' }}>
                {statusData.employmentTypes.map((et) => (
                  <div
                    key={et.type}
                    onClick={() => openDrillDown(`${et.type} Employees`, { employmentType: et.type })}
                    style={{
                      flex: 1,
                      padding: '10px',
                      background: 'var(--bg-secondary)',
                      borderRadius: '8px',
                      textAlign: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>{et.count}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{et.type}</div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>Work Arrangements</div>
              <div style={{ display: 'flex', gap: '8px' }}>
                {statusData.workModes.map((wm) => (
                  <div
                    key={wm.mode}
                    onClick={() => openDrillDown(`${wm.mode.toUpperCase()} Employees`, { workMode: wm.mode })}
                    style={{
                      flex: 1,
                      padding: '10px',
                      background: 'var(--bg-secondary)',
                      borderRadius: '8px',
                      textAlign: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#06b6d4' }}>{wm.count}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>{wm.mode}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Interactive Drill-Down Slide-Over Drawer */}
      {drawerOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          background: 'rgba(0,0,0,0.5)',
          zIndex: 9999,
          display: 'flex',
          justifyContent: 'flex-end',
        }}>
          <div style={{
            width: '100%',
            maxWidth: '560px',
            background: 'var(--bg-card)',
            height: '100%',
            padding: '1.5rem',
            overflowY: 'auto',
            boxShadow: '-4px 0 24px rgba(0,0,0,0.25)',
            display: 'flex',
            flexDirection: 'column',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>{drillDownTitle}</h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Showing {filteredEmployees.length} matching employee records
                </div>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}
              >
                <X size={24} />
              </button>
            </div>

            <div style={{ position: 'relative', marginBottom: '1rem' }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-secondary)' }} />
              <input
                type="text"
                placeholder="Filter by name, code or title..."
                value={drawerSearch}
                onChange={(e) => setDrawerSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 36px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                }}
              />
            </div>

            {drawerLoading ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <RefreshCw size={24} className="spin" />
                <div style={{ marginTop: '8px' }}>Querying MongoDB Atlas records...</div>
              </div>
            ) : filteredEmployees.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                No employees matching filter.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {filteredEmployees.map((e) => (
                  <div
                    key={e.id || e._id}
                    style={{
                      padding: '10px 12px',
                      background: 'var(--bg-secondary)',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{e.fullName}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          {e.employeeCode} • {e.roleName}
                        </div>
                      </div>
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: '6px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        background: e.riskLevel === 'high' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                        color: e.riskLevel === 'high' ? '#ef4444' : '#10b981',
                        textTransform: 'uppercase',
                      }}>
                        {e.riskLevel} risk
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '12px', marginTop: '8px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      <span>Dept: <strong>{e.department?.name || 'Assigned'}</strong></span>
                      <span>Location: <strong>{e.location?.city || 'Office'}</strong></span>
                      <span>Salary: <strong>${e.salary?.toLocaleString()}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
