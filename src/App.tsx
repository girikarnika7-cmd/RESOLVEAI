import { useEffect, useState } from 'react';
import { LandingPage } from './components/LandingPage';
import { AuthViews } from './components/AuthViews';
import { EmployeePortal } from './components/EmployeePortal';
import { AdminPortal } from './components/AdminPortal';
import { setAuthToken } from './lib/api';
import type { AuthUser } from './shared/types';

type PublicRoute = 'landing' | 'login' | 'signup';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [publicHistory, setPublicHistory] = useState<PublicRoute[]>(['landing']);

  const currentPublicRoute = publicHistory[publicHistory.length - 1];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [user, currentPublicRoute]);

  const pushPublicRoute = (route: PublicRoute) => {
    setPublicHistory((prev) => [...prev, route]);
  };

  const handlePublicBack = () => {
    setPublicHistory((prev) => {
      if (prev.length > 1) return prev.slice(0, -1);
      return ['landing'];
    });
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setPublicHistory(['landing']);
  };

  if (user) {
    if (user.role === 'admin') {
      return (
        <AdminPortal
          user={user}
          onUserUpdated={(updatedUser) => setUser(updatedUser)}
          onLogout={handleLogout}
        />
      );
    }
    return (
      <EmployeePortal
        user={user}
        onUserUpdated={(updatedUser) => setUser(updatedUser)}
        onLogout={handleLogout}
      />
    );
  }

  if (currentPublicRoute === 'login' || currentPublicRoute === 'signup') {
    return (
      <AuthViews
        mode={currentPublicRoute}
        onBack={handlePublicBack}
        onSwitchMode={(nextMode) => pushPublicRoute(nextMode)}
        onAuthenticated={(authedUser) => setUser(authedUser)}
      />
    );
  }

  return <LandingPage onNavigateLogin={() => pushPublicRoute('login')} />;
}
