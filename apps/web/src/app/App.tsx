import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import i18n from './i18n';
import type { ApiSession } from '../lib/api';
import { AppShell } from '../components/layout/AppShell';
import { LoginPage } from '../features/auth/LoginPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { StudentsPage } from '../features/students/StudentsPage';
import { TeachersPage } from '../features/teachers/TeachersPage';
import { SubjectsPage } from '../features/subjects/SubjectsPage';
import { CoursesPage } from '../features/courses/CoursesPage';
import { RulesPage } from '../features/rules/RulesPage';
import { GeneratorPage } from '../features/generator/GeneratorPage';
import { ResultsPage } from '../features/results/ResultsPage';
const SESSION_KEY = 'opentimetable-session';
export const App = () => {
  const [session, setSession] = useState<ApiSession | null>(() => {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as ApiSession) : null;
  });
  useEffect(() => {
    if (session) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      i18n.changeLanguage(session.preferredLanguage === 'EN' ? 'en' : 'de');
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  }, [session]);
  if (!session) {
    return <LoginPage onLogin={setSession} />;
  }
  return (
    <AppShell
      onLanguageChange={(language) => i18n.changeLanguage(language)}
      onLogout={() => setSession(null)}
      session={session}
    >
      <Routes>
        <Route element={<DashboardPage session={session} />} path="/" />
        <Route element={<StudentsPage session={session} />} path="/students" />
        <Route element={<TeachersPage session={session} />} path="/teachers" />
        <Route element={<SubjectsPage session={session} />} path="/subjects" />
        <Route element={<CoursesPage session={session} />} path="/courses" />
        <Route element={<RulesPage session={session} />} path="/rules" />
        <Route element={<GeneratorPage session={session} />} path="/generator" />
        <Route element={<ResultsPage session={session} />} path="/results" />
      </Routes>
    </AppShell>
  );
};
