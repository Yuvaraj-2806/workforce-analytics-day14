import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { PlatformProvider } from './contexts/PlatformContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ROLE_DEFAULT_ROUTES } from './config/permissions';
import AppLayout from './components/Layout/AppLayout';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient();

// Public / State Pages
import Login from './pages/Login';
import Unauthorized from './pages/Unauthorized';
import NotFound from './pages/NotFound';
import SessionExpired from './pages/SessionExpired';

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard';
import UserManagement from './pages/admin/UserManagement';
import RolePermissions from './pages/admin/RolePermissions';
import DepartmentManagement from './pages/admin/DepartmentManagement';
import AdminReports from './pages/admin/AdminReports';
import AuditLogs from './pages/admin/AuditLogs';
import AdminSettings from './pages/admin/AdminSettings';
import WorkforceAnalyticsHub from './pages/analytics/WorkforceAnalyticsHub';

// HR Pages
import HRDashboard from './pages/hr/HRDashboard';
import HREmployees from './pages/hr/HREmployees';
import HRRecruitment from './pages/hr/HRRecruitment';
import HRAttendance from './pages/hr/HRAttendance';
import HRLeave from './pages/hr/HRLeave';
import HRPerformance from './pages/hr/HRPerformance';
import HRAnalytics from './pages/hr/HRAnalytics';

// Manager Pages
import ManagerDashboard from './pages/manager/ManagerDashboard';
import ManagerTeam from './pages/manager/ManagerTeam';
import ManagerAttendance from './pages/manager/ManagerAttendance';
import ManagerLeave from './pages/manager/ManagerLeave';
import ManagerPerformance from './pages/manager/ManagerPerformance';
import ManagerAnalytics from './pages/manager/ManagerAnalytics';

// Team Lead & Employee Pages
import TeamLeadDashboard from './pages/teamlead/TeamLeadDashboard';
import EmployeeDashboard from './pages/employee/EmployeeDashboard';

// Shared Attendance Feature (Employee self-service Check-In / Check-Out)
import CheckInOut from './pages/attendance/CheckInOut';
import Corrections from './pages/attendance/Corrections';
import Approvals from './pages/attendance/Approvals';
import AttendanceInsights from './pages/attendance/AttendanceInsights';

// Automatically redirects from root "/" to the appropriate role-based dashboard
function RootRedirect() {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const targetRoute = ROLE_DEFAULT_ROUTES[user.role] || '/admin/dashboard';
  return <Navigate to={targetRoute} replace />;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <PlatformProvider>
            <Router>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/unauthorized" element={<Unauthorized />} />
                <Route path="/session-expired" element={<SessionExpired />} />
                
                {/* Protected Application Routes (RBAC enforced dynamically by ProtectedRoute) */}
                <Route element={<ProtectedRoute />}>
                  <Route path="/" element={<RootRedirect />} />
                  <Route element={<AppLayout />}>
                    {/* Admin Module */}
                    <Route path="/admin/dashboard" element={<AdminDashboard />} />
                    <Route path="/admin/users" element={<UserManagement />} />
                    <Route path="/admin/roles" element={<RolePermissions />} />
                    <Route path="/admin/departments" element={<DepartmentManagement />} />
                    <Route path="/admin/reports" element={<WorkforceAnalyticsHub />} />
                    <Route path="/admin/analytics" element={<WorkforceAnalyticsHub />} />
                    <Route path="/admin/audit-logs" element={<AuditLogs />} />
                    <Route path="/admin/settings" element={<AdminSettings />} />
                    <Route path="/admin/check-in-out" element={<CheckInOut />} />
                    <Route path="/admin/attendance-corrections" element={<Corrections />} />
                    <Route path="/admin/attendance-approvals" element={<Approvals />} />
                    <Route path="/admin/attendance-insights" element={<AttendanceInsights />} />
                    
                    {/* HR Module */}
                    <Route path="/hr/dashboard" element={<HRDashboard />} />
                    <Route path="/hr/employees" element={<HREmployees />} />
                    <Route path="/hr/recruitment" element={<HRRecruitment />} />
                    <Route path="/hr/attendance" element={<HRAttendance />} />
                    <Route path="/hr/check-in-out" element={<CheckInOut />} />
                    <Route path="/hr/attendance-corrections" element={<Corrections />} />
                    <Route path="/hr/attendance-approvals" element={<Approvals />} />
                    <Route path="/hr/attendance-insights" element={<AttendanceInsights />} />
                    <Route path="/hr/leave" element={<HRLeave />} />
                    <Route path="/hr/performance" element={<HRPerformance />} />
                    <Route path="/hr/analytics" element={<WorkforceAnalyticsHub />} />
                    <Route path="/hr/reports" element={<WorkforceAnalyticsHub />} />
                    
                    {/* Manager Module */}
                    <Route path="/manager/dashboard" element={<ManagerDashboard />} />
                    <Route path="/manager/team" element={<ManagerTeam />} />
                    <Route path="/manager/attendance" element={<ManagerAttendance />} />
                    <Route path="/manager/check-in-out" element={<CheckInOut />} />
                    <Route path="/manager/attendance-corrections" element={<Corrections />} />
                    <Route path="/manager/attendance-approvals" element={<Approvals />} />
                    <Route path="/manager/attendance-insights" element={<AttendanceInsights />} />
                    <Route path="/manager/leave-requests" element={<ManagerLeave />} />
                    <Route path="/manager/leave" element={<ManagerLeave />} />
                    <Route path="/manager/performance" element={<ManagerPerformance />} />
                    <Route path="/manager/analytics" element={<WorkforceAnalyticsHub />} />
                    <Route path="/manager/reports" element={<WorkforceAnalyticsHub />} />

                    {/* Team Lead Module */}
                    <Route path="/teamlead/dashboard" element={<TeamLeadDashboard />} />
                    <Route path="/teamlead/check-in-out" element={<CheckInOut />} />
                    <Route path="/teamlead/attendance" element={<AttendanceInsights />} />
                    <Route path="/teamlead/productivity" element={<ManagerPerformance />} />

                    {/* Employee Module */}
                    <Route path="/employee/dashboard" element={<EmployeeDashboard />} />
                    <Route path="/employee/check-in-out" element={<CheckInOut />} />
                    <Route path="/employee/attendance" element={<AttendanceInsights />} />
                    <Route path="/employee/corrections" element={<Corrections />} />
                  </Route>
                </Route>

                <Route path="/404" element={<NotFound />} />
                <Route path="*" element={<Navigate to="/404" replace />} />
              </Routes>
            </Router>
          </PlatformProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
