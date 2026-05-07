import type { FormEvent } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiSession } from '../../lib/api';
import { apiRequest } from '../../lib/api';
import { Button, Card, Input } from '../../components/ui/primitives';

export const LoginPage = ({ onLogin }: { onLogin: (session: ApiSession) => void }) => {
  const { t, i18n } = useTranslation();
  const [email, setEmail] = useState('admin@opentimetable.local');
  const [password, setPassword] = useState('Admin123!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const session = await apiRequest<ApiSession>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      onLogin(session);
      i18n.changeLanguage(session.preferredLanguage === 'EN' ? 'en' : 'de');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <Card className="w-full max-w-lg p-8">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold text-slate-900">{t('app.title')}</h1>
          <p className="mt-2 text-sm text-slate-500">{t('app.subtitle')}</p>
        </div>

        <form className="space-y-4" onSubmit={submit}>
          <label className="block text-sm font-medium text-slate-700">
            {t('auth.email')}
            <Input className="mt-2" onChange={(event) => setEmail(event.target.value)} value={email} />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            {t('auth.password')}
            <Input className="mt-2" onChange={(event) => setPassword(event.target.value)} type="password" value={password} />
          </label>

          {error ? <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

          <Button className="w-full" disabled={loading} type="submit">
            {loading ? t('auth.signingIn') : t('auth.signIn')}
          </Button>
          <p className="text-sm text-slate-500">{t('auth.demoHint')}</p>
        </form>
      </Card>
    </div>
  );
};

