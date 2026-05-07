export interface ApiSession {
  token: string;
  role: 'ADMIN' | 'STAFF';
  displayName: string;
  preferredLanguage: 'DE' | 'EN';
}

export const apiRequest = async <T>(path: string, options: RequestInit = {}, session?: ApiSession | null): Promise<T> => {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || 'Request failed');
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return response.json() as Promise<T>;
  }

  return response.text() as T;
};

export const downloadFile = async (path: string, session: ApiSession) => {
  const response = await fetch(path, {
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Download failed');
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? 'attachment; filename="export"';
  const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? 'export';
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

