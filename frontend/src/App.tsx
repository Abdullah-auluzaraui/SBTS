import React, { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { useTranslation } from 'react-i18next';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardSkeleton from './components/DashboardSkeleton';
import DemoRoleSwitcher from './components/DemoRoleSwitcher';

// Pages
import Landing from './pages/Landing';
import Login from './pages/Login';

// Each role downloads only its own screens
const Register = lazy(() => import('./pages/Register'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const DriverDashboard = lazy(() => import('./pages/DriverDashboard'));
const ParentDashboard = lazy(() => import('./pages/ParentDashboard'));
const SuperAdminDashboard = lazy(() => import('./pages/SuperAdminDashboard'));
const AdminLayout = lazy(() => import('./components/AdminLayout'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const BusManagement = lazy(() => import('./pages/admin/BusManagement'));
const FleetMap = lazy(() => import('./pages/admin/FleetMap'));
const StudentManagement = lazy(() => import('./pages/admin/StudentManagement'));
const AttendanceRecords = lazy(() => import('./pages/admin/AttendanceRecords'));
const DriverManagement = lazy(() => import('./pages/admin/DriverManagement'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));

function App(): React.JSX.Element {
  useAuth(); // ensures AuthContext is initialized (interceptors registered in context)
  const { i18n } = useTranslation();
  const { pathname } = useLocation();

  useEffect(() => {
    const isAr = i18n.language?.startsWith('ar');
    const dir = isAr ? 'rtl' : 'ltr';
    document.documentElement.lang = i18n.language;
    document.documentElement.dir = dir;
    document.title = isAr ? 'منظومة النقل المدرسي الذكي | SBTS' : 'Smart Bus Transport System | SBTS';
  }, [i18n.language]);

  const isDemoMode = import.meta.env.VITE_DEMO_MODE === 'true';

  return (
    <div className="min-h-dvh flex flex-col">
      {isDemoMode && pathname !== '/' && <DemoRoleSwitcher />}
      <Suspense fallback={<DashboardSkeleton />}>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={isDemoMode ? <Landing /> : <Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/onboarding" element={<Onboarding />} />

        {/* /super → requires role: 'superadmin' */}
        <Route element={<ProtectedRoute allowedRoles={['superadmin']} />}>
          <Route path="/super" element={<SuperAdminDashboard />} />
        </Route>

        {/* /admin → requires role: 'schooladmin' — nested sub-routes */}
        <Route element={<ProtectedRoute allowedRoles={['schooladmin']} />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="buses" element={<BusManagement />} />
            <Route path="routes" element={<FleetMap />} />
            <Route path="students" element={<StudentManagement />} />
            <Route path="attendance" element={<AttendanceRecords />} />
            <Route path="drivers" element={<DriverManagement />} />
          </Route>
          {/* Profile is a standalone full-page route — NOT nested inside AdminLayout */}
          <Route path="/admin/profile" element={<ProfilePage />} />
        </Route>

        {/* /driver → requires role: 'driver' */}
        <Route element={<ProtectedRoute allowedRoles={['driver']} />}>
          <Route path="/driver" element={<DriverDashboard />} />
          <Route path="/driver/profile" element={<ProfilePage />} />
        </Route>

        {/* /parent → requires role: 'parent' */}
        <Route element={<ProtectedRoute allowedRoles={['parent']} />}>
          <Route path="/parent" element={<ParentDashboard />} />
          <Route path="/parent/profile" element={<ProfilePage />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
      </Suspense>
    </div>
  );
}

export default App;
