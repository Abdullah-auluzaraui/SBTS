import React, { useState, ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, Bus, ChevronDown, LogOut, LucideIcon, MoreHorizontal, UserCircle } from 'lucide-react';
import { useAuth, UserRole } from '../context/AuthContext';
import useNotifications, { Notification } from '../hooks/useNotifications';
import LanguageSwitcher from './LanguageSwitcher';
import LogoutConfirmModal from './LogoutConfirmModal';
import { Button, Toast, usePopover } from './ui';

export interface NavItem {
  title: string;
  icon: LucideIcon;
  path: string;
}

interface MainLayoutProps {
  children: ReactNode;
  onRefreshRequired?: () => void;
  /** Section links: a side rail on large screens, a bottom bar on small ones. */
  nav?: NavItem[];
}

const PROFILE_PATHS: Partial<Record<UserRole, string>> = {
  parent:      '/parent/profile',
  driver:      '/driver/profile',
  schooladmin: '/admin/profile',
};

const MENU = 'absolute end-0 z-50 bg-white rounded-surface shadow-floating animate-pop';
const MENU_ITEM = 'w-full flex items-center gap-3 px-4 min-h-12 text-sm text-start text-slate-800 transition-colors duration-150 hover:bg-slate-100';
const BOTTOM_ITEM = 'flex-1 flex flex-col items-center justify-center gap-1 min-h-14 text-xs transition-colors duration-150';

const MainLayout: React.FC<MainLayoutProps> = ({ children, onRefreshRequired, nav }) => {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const { t, i18n } = useTranslation();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const { notifications, unreadCount, markAsRead, markAllAsRead, toastData, setToastData } =
    useNotifications({ onRefreshRequired });
  const bell = usePopover();
  const account = usePopover();
  const more = usePopover();

  const profilePath = user ? PROFILE_PATHS[user.role] : undefined;

  const titleOf = (n: Notification) => (n.notificationType ? t(`notifications.${n.notificationType}.title`) : (n.title as string));
  const bodyOf = (n: Notification) => (n.notificationType ? t(`notifications.${n.notificationType}.body`) : n.message);

  const activeIndex = nav?.findIndex((item) => item.path === pathname) ?? -1;
  const tabs = nav?.slice(0, 4) ?? [];
  const overflow = nav?.slice(4) ?? [];

  return (
    <div className="flex-1 flex flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[1200] focus:px-4 focus:py-3 focus:rounded-control focus:bg-white focus:shadow-floating">
        {t('common.skipToContent')}
      </a>

      <header className="sticky top-0 z-[1000] bg-white border-b border-slate-200">
        <div className="flex items-center justify-between h-16 px-4 sm:px-6">
          <span className="flex items-center gap-2 text-lg font-semibold" dir="ltr">
            <Bus size={24} className="text-primary-700" aria-hidden />
            SBTS
          </span>

          {user && (
            <div className="flex items-center gap-1">
              <LanguageSwitcher />

              {user.role === 'parent' && (
                <div className="relative" ref={bell.ref}>
                  <button
                    type="button"
                    onClick={() => bell.setOpen(!bell.open)}
                    aria-expanded={bell.open}
                    aria-label={unreadCount > 0 ? t('common.unreadNotifications', { count: unreadCount }) : t('common.notifications')}
                    className="relative w-11 h-11 inline-flex items-center justify-center rounded-control text-slate-700 transition-[transform,background-color] duration-150 hover:bg-slate-100 active:scale-95"
                  >
                    <Bell size={20} aria-hidden />
                    {unreadCount > 0 && (
                      <span className="absolute top-1 end-1 min-w-5 h-5 px-1 inline-flex items-center justify-center rounded-full bg-red-700 text-white text-xs font-medium tabular-nums">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {bell.open && (
                    <div className={`${MENU} top-full mt-2 w-80 max-w-[calc(100vw-2rem)] max-sm:fixed max-sm:inset-x-4 max-sm:top-auto max-sm:w-auto overflow-hidden`}>
                      <div className="flex items-center justify-between ps-4 pe-1 py-1">
                        <h2 className="font-medium">{t('common.notifications')}</h2>
                        {unreadCount > 0 && <Button variant="ghost" onClick={markAllAsRead}>{t('common.markAllAsRead')}</Button>}
                      </div>
                      <ul className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100 border-t border-slate-100">
                        {notifications.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-600">{t('common.noNotifications')}</li>}
                        {notifications.slice(0, 10).map((n) => (
                          <li key={n._id}>
                            <button type="button" onClick={() => { if (!n.isRead) markAsRead(n._id); }} className="w-full flex gap-3 px-4 py-3 text-start transition-colors duration-150 hover:bg-slate-50">
                              <span className={`mt-2 w-2 h-2 rounded-full shrink-0 ${n.isRead ? 'bg-transparent' : n.type === 'urgent_alert' ? 'bg-red-600' : 'bg-primary-600'}`} aria-hidden />
                              <span className="flex-1 min-w-0">
                                <span className="flex items-baseline justify-between gap-3">
                                  <span className={`text-sm ${n.isRead ? 'text-slate-700' : 'font-medium text-slate-900'}`}>{titleOf(n)}</span>
                                  <time className="shrink-0 text-xs text-slate-600">
                                    {new Date(n.createdAt).toLocaleTimeString(i18n.language?.startsWith('ar') ? 'ar-u-nu-latn' : 'en', { hour: '2-digit', minute: '2-digit' })}
                                  </time>
                                </span>
                                <span className="block mt-0.5 text-sm text-slate-600 leading-relaxed">{bodyOf(n)}</span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="relative" ref={account.ref}>
                <button
                  type="button"
                  onClick={() => account.setOpen(!account.open)}
                  aria-expanded={account.open}
                  aria-label={t('common.account')}
                  className="flex items-center gap-2 min-h-11 px-1.5 sm:pe-2.5 rounded-control transition-[transform,background-color] duration-150 hover:bg-slate-100 active:scale-[0.97]"
                >
                  <span className="w-8 h-8 rounded-full bg-primary-100 text-primary-900 text-sm font-medium inline-flex items-center justify-center" aria-hidden>
                    {user.name?.charAt(0)}
                  </span>
                  <span className="hidden sm:block max-w-40 truncate text-sm">{user.name}</span>
                  <ChevronDown size={16} aria-hidden className={`text-slate-600 transition-transform duration-200 ease-out ${account.open ? 'rotate-180' : ''}`} />
                </button>
                {account.open && (
                  <div className={`${MENU} top-full mt-2 w-60 py-2`}>
                    <div className="px-4 pt-1 pb-3">
                      <p className="font-medium truncate">{user.name}</p>
                      <p className="text-sm text-slate-600">{t(`roles.${user.role}`)}</p>
                    </div>
                    {profilePath && (
                      <Link to={profilePath} onClick={() => account.setOpen(false)} className={MENU_ITEM}>
                        <UserCircle size={18} aria-hidden />{t('admin.profile')}
                      </Link>
                    )}
                    <button type="button" onClick={() => { account.setOpen(false); setConfirmLogout(true); }} className={`${MENU_ITEM} text-red-700`}>
                      <LogOut size={18} aria-hidden />{t('common.logout')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {toastData && (
        <Toast tone={toastData.type === 'urgent_alert' ? 'error' : 'success'} onClose={() => setToastData(null)}>
          <span className="block font-medium">{titleOf(toastData)}</span>
          <span className="block text-slate-300">{bodyOf(toastData)}</span>
        </Toast>
      )}

      <div className="flex-1 flex">
        {nav && (
          <nav aria-label={t('common.sections')} className="hidden lg:block w-60 shrink-0 bg-white border-e border-slate-200">
            <div className="sticky top-16 p-3">
              {activeIndex >= 0 && (
                <span
                  aria-hidden
                  className="absolute inset-x-3 top-3 h-11 rounded-control bg-primary-50 transition-transform duration-300 ease-spring"
                  style={{ transform: `translateY(${activeIndex * 3}rem)` }}
                />
              )}
              <ul className="relative space-y-1">
                {nav.map((item) => (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      end
                      className={({ isActive }) => `flex items-center gap-3 h-11 px-3 rounded-control text-sm transition-colors duration-150 ${isActive ? 'font-medium text-primary-900' : 'text-slate-700 hover:bg-slate-100'}`}
                    >
                      <item.icon size={20} aria-hidden />{item.title}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        )}

        <main id="main" tabIndex={-1} className={`flex-1 min-w-0 flex flex-col w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 outline-none ${nav ? 'max-lg:pb-24' : ''}`}>
          {children}
        </main>
      </div>

      {nav && (
        <nav aria-label={t('common.sections')} className="lg:hidden fixed inset-x-0 bottom-0 z-[1000] flex bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
          {tabs.map((item) => (
            <NavLink key={item.path} to={item.path} end className={({ isActive }) => `${BOTTOM_ITEM} ${isActive ? 'font-medium text-primary-800' : 'text-slate-600'}`}>
              <item.icon size={20} aria-hidden />
              <span className="truncate max-w-full px-1">{item.title}</span>
            </NavLink>
          ))}
          <div className="relative flex-1 flex" ref={more.ref}>
            <button type="button" aria-expanded={more.open} onClick={() => more.setOpen(!more.open)} className={`${BOTTOM_ITEM} ${activeIndex >= 4 ? 'font-medium text-primary-800' : 'text-slate-600'}`}>
              <MoreHorizontal size={20} aria-hidden />
              {t('common.more')}
            </button>
            {more.open && (
              <div className={`${MENU} bottom-full mb-2 me-2 w-52 py-2`}>
                {overflow.map((item) => (
                  <NavLink key={item.path} to={item.path} onClick={() => more.setOpen(false)} className={MENU_ITEM}>
                    <item.icon size={18} aria-hidden />{item.title}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        </nav>
      )}

      {confirmLogout && <LogoutConfirmModal onClose={() => setConfirmLogout(false)} onConfirm={logout} />}
    </div>
  );
};

export default MainLayout;
