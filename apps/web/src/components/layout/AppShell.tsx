import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ApiSession } from '../../lib/api';
import { Button } from '../ui/primitives';

const sections = ['dashboard', 'students', 'teachers', 'subjects', 'courses', 'rules', 'generator', 'results'] as const;

export const AppShell = ({
  session,
  onLogout,
  onLanguageChange,
  children,
}: {
  session: ApiSession;
  onLogout: () => void;
  onLanguageChange: (language: 'de' | 'en') => void;
  children: ReactNode;
}) => {
  const { t, i18n } = useTranslation();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xl font-semibold text-slate-900">{t('app.title')}</p>
            <p className="text-sm text-slate-500">{session.displayName}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className={`rounded-lg px-3 py-2 text-sm ${i18n.language === 'de' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
              onClick={() => onLanguageChange('de')}
              type="button"
            >
              {t('common.german')}
            </button>
            <button
              className={`rounded-lg px-3 py-2 text-sm ${i18n.language === 'en' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
              onClick={() => onLanguageChange('en')}
              type="button"
            >
              {t('common.english')}
            </button>
            <Button onClick={onLogout} variant="secondary">
              {t('auth.logout')}
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        <nav className="flex gap-2 overflow-x-auto lg:w-64 lg:flex-col">
          {sections.map((section) => (
            <NavLink
              key={section}
              className={({ isActive }) =>
                `rounded-xl px-4 py-3 text-sm font-medium ${isActive ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`
              }
              to={section === 'dashboard' ? '/' : `/${section}`}
            >
              {t(`nav.${section}`)}
            </NavLink>
          ))}
        </nav>
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
};

