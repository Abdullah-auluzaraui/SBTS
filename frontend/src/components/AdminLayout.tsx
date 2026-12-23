import React, { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard, Bus, Map, GraduationCap, ClipboardList, UserCog } from 'lucide-react';
import MainLayout, { NavItem } from './MainLayout';
import { Skeleton, Surface } from './ui';

const AdminLayout: React.FC = () => {
  const { t } = useTranslation();

  // Most used first: small screens keep four in reach and fold the rest away.
  const nav: NavItem[] = [
    { title: t('admin.dashboard'),  icon: LayoutDashboard, path: '/admin' },
    { title: t('admin.routes'),     icon: Map,             path: '/admin/routes' },
    { title: t('admin.students'),   icon: GraduationCap,   path: '/admin/students' },
    { title: t('admin.buses'),      icon: Bus,             path: '/admin/buses' },
    { title: t('admin.drivers'),    icon: UserCog,         path: '/admin/drivers' },
    { title: t('admin.attendance'), icon: ClipboardList,   path: '/admin/attendance' },
  ];

  return (
    <MainLayout nav={nav}>
      <Suspense fallback={<Surface><Skeleton /></Surface>}>
        <Outlet />
      </Suspense>
    </MainLayout>
  );
};

export default AdminLayout;
