import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bus, ChevronLeft, Loader2 } from 'lucide-react';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { DEMO_PASSWORD, DEMO_USERS_MAP } from '../components/DemoRoleSwitcher';
import { useAuth, UserRole } from '../context/AuthContext';
import api from '../services/apiService';

const LiveRouteScene = lazy(() => import('../components/LiveRouteScene'));

const ROLES: UserRole[] = ['parent', 'driver', 'schooladmin', 'superadmin'];

const Landing: React.FC = () => {
  const { t } = useTranslation();
  const { login } = useAuth();
  const [entering, setEntering] = useState<UserRole | null>(null);
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);

  // The free host sleeps when idle: wake it while the visitor watches the map.
  useEffect(() => {
    api.get('/health').catch(() => {});
  }, []);

  useEffect(() => {
    if (!entering) return;
    const timer = setTimeout(() => setSlow(true), 2500);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [entering]);

  const enter = async (role: UserRole) => {
    setFailed(false);
    setEntering(role);
    try {
      await login(DEMO_USERS_MAP[role].username, DEMO_PASSWORD);
    } catch {
      setFailed(true);
      setEntering(null);
    }
  };

  return (
    <div className="min-h-dvh lg:h-dvh bg-white text-slate-900 flex flex-col lg:grid lg:grid-cols-[minmax(24rem,30rem)_1fr]">
      <div className="contents lg:flex lg:flex-col lg:overflow-y-auto lg:px-12 lg:py-8">
        <header className="flex items-center justify-between px-5 py-4 lg:p-0">
          <span className="flex items-center gap-2 text-lg font-semibold" dir="ltr">
            <Bus size={24} className="text-primary-700" />
            SBTS
          </span>
          <div className="flex items-center gap-4">
            <Link to="/login" className="text-sm text-slate-600 hover:text-slate-900 min-h-11 min-w-11 inline-flex items-center">{t('landing.signIn')}</Link>
            <LanguageSwitcher />
          </div>
        </header>

        <main className="px-5 pt-4 pb-6 lg:px-0 lg:py-8 lg:my-auto">
          <h1 className="text-3xl lg:text-[2.75rem] font-semibold leading-snug lg:leading-tight text-balance">{t('landing.title')}</h1>
          <p className="mt-3 lg:mt-5 lg:text-lg text-slate-600 leading-relaxed text-balance">{t('landing.subtitle')}</p>

          <h2 className="mt-7 lg:mt-12 text-sm text-slate-500">{t('landing.enterAs')}</h2>
          <ul className="mt-1 divide-y divide-slate-200">
            {ROLES.map((role) => {
              const Icon = DEMO_USERS_MAP[role].icon;
              return (
                <li key={role}>
                  <button
                    type="button"
                    disabled={!!entering}
                    onClick={() => enter(role)}
                    className="w-full flex items-center gap-4 py-3.5 text-start font-medium hover:text-primary-700 disabled:cursor-wait"
                  >
                    <Icon size={20} className="text-primary-700" />
                    <span className="flex-1">{t(`roles.${role}`)}</span>
                    {entering === role
                      ? <Loader2 size={18} className="animate-spin text-primary-700" />
                      : <ChevronLeft size={18} className="text-slate-400 ltr:rotate-180" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <p role="status" className={`min-h-6 mt-2 text-sm ${failed ? 'text-red-700' : 'text-slate-600'}`}>
            {failed ? t('landing.failed') : slow ? t('landing.waking') : ''}
          </p>
        </main>

        <footer className="order-last flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-4 lg:p-0 text-sm text-slate-500">
          <a href="https://github.com/Abdullah-auluzaraui/SBTS" target="_blank" rel="noreferrer" className="min-h-11 inline-flex items-center text-slate-700 underline underline-offset-4 hover:text-primary-700">
            {t('landing.source')}
          </a>
          <span dir="ltr">React, Node.js, MongoDB, Socket.IO</span>
        </footer>
      </div>

      <section className="h-[26rem] lg:h-auto shrink-0 lg:shrink bg-slate-100">
        <Suspense><LiveRouteScene /></Suspense>
      </section>
    </div>
  );
};

export default Landing;
