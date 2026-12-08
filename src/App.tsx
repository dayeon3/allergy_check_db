import { useCallback, useEffect, useState } from 'react';
import { AdminApp } from './components/AdminApp';
import { UserApp } from './components/UserApp';

function isAdminLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname;
  const hash = window.location.hash.replace(/^#/, '');
  return pathname === '/admin' || pathname.startsWith('/admin/') || hash === 'admin';
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const [isAdmin, setIsAdmin] = useState<boolean>(() => isAdminLocation());

  useEffect(() => {
    if (window.location.hash === '#admin' && window.location.pathname !== '/admin') {
      window.history.replaceState(null, '', '/admin');
    }

    const syncLocation = () => {
      setIsAdmin(isAdminLocation());
    };
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('hashchange', syncLocation);
    return () => {
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('hashchange', syncLocation);
    };
  }, []);

  const handleOpenUserApp = useCallback(() => {
    window.history.pushState(null, '', '/');
    setIsAdmin(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleToggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  if (isAdmin) {
    return (
      <AdminApp
        darkMode={darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        onOpenUserApp={handleOpenUserApp}
      />
    );
  }

  return <UserApp darkMode={darkMode} onToggleDarkMode={handleToggleDarkMode} />;
}
