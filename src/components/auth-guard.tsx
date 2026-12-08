
'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/context/auth-context';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, isAppUser, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  // Pages accessible without authentication.
  const isPublicPage =
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname.startsWith('/quote/');

  useEffect(() => {
    if (loading || isPublicPage) return;

    if (!user || !isAppUser) {
      router.replace('/login');
    }
  }, [user, isAppUser, loading, isPublicPage, router]);

  if (isPublicPage) {
    return <>{children}</>;
  }

  if (loading || !user || !isAppUser) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin" />
      </div>
    );
  }

  return <>{children}</>;
}
