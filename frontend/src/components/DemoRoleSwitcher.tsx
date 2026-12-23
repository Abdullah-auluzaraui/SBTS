import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bus, Check, ChevronDown, Loader2, LucideIcon, RotateCcw, School, ShieldCheck, Users } from 'lucide-react';
import { useAuth, UserRole } from '../context/AuthContext';
import api from '../services/apiService';
import { Button, ConfirmDialog, Dialog, Toast } from './ui';

export const DEMO_PASSWORD = 'Aa1234';

export const DEMO_USERS_MAP: Record<UserRole, { username: string; icon: LucideIcon }> = {
  parent: { username: 'parent001', icon: Users },
  driver: { username: 'driver01', icon: Bus },
  schooladmin: { username: 's_admin', icon: School },
  superadmin: { username: 'superadmin', icon: ShieldCheck },
};

const ROLES = Object.keys(DEMO_USERS_MAP) as UserRole[];
const TOUR: UserRole[] = ['driver', 'parent', 'schooladmin'];

/** Sits above the app in normal flow, so it never covers the page it belongs to. */
const DemoRoleSwitcher: React.FC = () => {
  const { user, login, logout, isAuthenticated } = useAuth();
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<'roles' | 'tour' | 'reset' | null>(null);
  const [switchingTo, setSwitchingTo] = useState<UserRole | null>(null);
  const [resetting, setResetting] = useState(false);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const showToast = (tone: 'success' | 'error', message: string) => {
    setToast({ tone, message });
    setTimeout(() => setToast(null), 3500);
  };

  const switchTo = async (role: UserRole) => {
    if (switchingTo) return;
    if (user?.role === role) return setDialog(null);
    setSwitchingTo(role);
    try {
      if (isAuthenticated) {
        logout();
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      await login(DEMO_USERS_MAP[role].username, DEMO_PASSWORD);
      setDialog(null);
    } catch (err: any) {
      showToast('error', err.message || t('demo.switchFailed'));
    } finally {
      setSwitchingTo(null);
    }
  };

  const reset = async () => {
    setResetting(true);
    try {
      await api.post('/demo/reset');
      showToast('success', t('demo.resetDone'));
      setTimeout(() => window.location.reload(), 1000);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || t('demo.resetFailed'));
    } finally {
      setResetting(false);
      setDialog(null);
    }
  };

  const link = 'min-h-11 px-3 text-sm text-slate-300 hover:text-white transition-colors duration-150 focus-visible:outline-white';

  return (
    <aside aria-label={t('demo.label')} className="bg-slate-900 text-white shrink-0">
      <div className="flex items-center justify-between gap-4 min-h-12 px-4 sm:px-6">
        <span className="hidden md:block text-sm text-slate-300 lg:w-40">{t('demo.label')}</span>

        <div className="hidden md:flex items-center">
          {ROLES.map((role) => {
            const active = user?.role === role;
            return (
              <button
                key={role}
                type="button"
                aria-pressed={active}
                disabled={!!switchingTo}
                onClick={() => switchTo(role)}
                className={`relative inline-flex items-center gap-2 min-h-12 px-4 text-sm transition-colors duration-150 focus-visible:outline-white focus-visible:-outline-offset-2 disabled:cursor-wait ${active ? 'text-white font-medium' : 'text-slate-300 hover:text-white'}`}
              >
                {switchingTo === role && <Loader2 size={14} className="animate-spin" aria-hidden />}
                {t(`roles.${role}`)}
                <span aria-hidden className={`absolute inset-x-4 bottom-0 h-0.5 bg-amber-400 transition-transform duration-300 ease-out ${active ? '' : 'scale-x-0'}`} />
              </button>
            );
          })}
        </div>

        <button type="button" onClick={() => setDialog('roles')} className={`md:hidden inline-flex items-center gap-2 -ms-3 ${link}`}>
          {t('demo.label')}
          {user && <span className="text-white font-medium">{t(`roles.${user.role}`)}</span>}
          <ChevronDown size={16} aria-hidden />
        </button>

        <div className="flex lg:min-w-40 justify-end whitespace-nowrap -me-3">
          <button type="button" onClick={() => setDialog('tour')} className={link}>{t('demo.tour')}</button>
          <button type="button" onClick={() => setDialog('reset')} className={`hidden md:block ${link}`}>{t('demo.reset')}</button>
        </div>
      </div>

      {dialog === 'roles' && (
        <Dialog title={t('landing.enterAs')} size="sm" onClose={() => setDialog(null)} flush
          footer={<Button variant="ghost" icon={RotateCcw} onClick={() => setDialog('reset')}>{t('demo.resetTitle')}</Button>}>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {ROLES.map((role) => {
              const Icon = DEMO_USERS_MAP[role].icon;
              return (
                <li key={role}>
                  <button type="button" disabled={!!switchingTo} onClick={() => switchTo(role)} className="w-full flex items-center gap-4 px-5 min-h-14 text-start transition-colors duration-150 hover:bg-slate-50 focus-visible:-outline-offset-2">
                    <Icon size={20} className="text-primary-700" aria-hidden />
                    <span className="flex-1">{t(`roles.${role}`)}</span>
                    {switchingTo === role ? <Loader2 size={18} className="animate-spin" aria-hidden /> : user?.role === role && <Check size={18} className="text-primary-700" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Dialog>
      )}

      {dialog === 'tour' && (
        <Dialog title={t('demo.tourTitle')} onClose={() => setDialog(null)}>
          <ol className="space-y-5">
            {TOUR.map((role, i) => (
              <li key={role} className="flex gap-4">
                <span className="w-8 h-8 shrink-0 rounded-full bg-primary-50 text-primary-900 text-sm font-medium inline-flex items-center justify-center" aria-hidden>{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="pt-1 leading-relaxed">{t(`demo.steps.${role}`)}</p>
                  <Button variant="secondary" className="mt-2" loading={switchingTo === role} disabled={!!switchingTo} onClick={() => switchTo(role)}>
                    {t('demo.enterAs', { role: t(`roles.${role}`) })}
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        </Dialog>
      )}

      {dialog === 'reset' && (
        <ConfirmDialog
          danger
          title={t('demo.resetTitle')}
          message={t('demo.resetMessage')}
          confirmLabel={t('demo.reset')}
          busy={resetting}
          onConfirm={reset}
          onClose={() => setDialog(null)}
        />
      )}

      {toast && <Toast tone={toast.tone}>{toast.message}</Toast>}
    </aside>
  );
};

export default DemoRoleSwitcher;
