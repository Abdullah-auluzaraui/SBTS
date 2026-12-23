import React, { lazy, ReactNode, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bus } from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';

const LiveRouteScene = lazy(() => import('./LiveRouteScene'));

interface AuthShellProps {
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
}

/** Signed-out pages share the landing page's frame: the form beside the live route. */
const AuthShell: React.FC<AuthShellProps> = ({ title, subtitle, children }) => {
  // Decided once: small screens should not load a map they never show.
  const [showScene] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  return (
    <div className="flex-1 bg-white lg:grid lg:grid-cols-[minmax(26rem,32rem)_1fr]">
      <div className="flex flex-col min-w-0 px-5 sm:px-12 py-4 lg:py-8">
        <header className="flex items-center justify-between w-full max-w-md mx-auto">
          <Link to="/" className="flex items-center gap-2 min-h-11 rounded-control text-lg font-semibold" dir="ltr">
            <Bus size={24} className="text-primary-700" aria-hidden />
            SBTS
          </Link>
          <LanguageSwitcher />
        </header>
        <main className="w-full max-w-md mx-auto my-auto py-8">
          <h1 className="text-3xl font-semibold leading-snug text-balance">{title}</h1>
          {subtitle && <p className="mt-2 text-slate-600 leading-relaxed">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </main>
      </div>
      {showScene && (
        <div className="hidden lg:block relative bg-slate-100">
          <div className="sticky top-0 h-dvh"><Suspense><LiveRouteScene /></Suspense></div>
        </div>
      )}
    </div>
  );
};

export default AuthShell;
