
'use client';

import { useAuth } from '@/context/auth-context';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import {
  Loader2,
  Wrench,
  Package,
  FileArchive,
  ShieldCheck,
  Bot,
  Activity,
} from 'lucide-react';

import {
  SidebarProvider,
  Sidebar,
  SidebarTrigger,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from '@/components/ui/sidebar';

import Link from 'next/link';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isAppUser, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push('/login');
      } else if (!isAppUser) {
        router.push('/');
      }
    }
  }, [user, isAppUser, loading, router]);

  if (!isClient || loading || !user || !isAppUser) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  const isActive = (path: string) => pathname === path;

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarContent>
          <SidebarHeader>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold font-headline">
                Admin Panel
              </h2>
              <SidebarTrigger />
            </div>
          </SidebarHeader>

          <SidebarMenu>
            {/* Dashboard */}
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={isActive('/admin/dashboard')}
              >
                <Link href="/admin/dashboard">
                  <Wrench />
                  <span>Dashboard</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>

            {/* Orders */}
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={isActive('/admin/orders')}
              >
                <Link href="/admin/orders">
                  <Package />
                  <span>Orders</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>

            {/* Documents */}
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={isActive('/admin/documents')}
              >
                <Link href="/admin/documents">
                  <FileArchive />
                  <span>Documents</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>

            {/* Audit Log */}
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={isActive('/admin/audit-log')}
              >
                <Link href="/admin/audit-log">
                  <ShieldCheck />
                  <span>Audit Log</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>

            {/* LLM Settings */}
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={isActive('/admin/llm-settings')}
              >
                <Link href="/admin/llm-settings">
                  <Bot />
                  <span>LLM Settings</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>

            {/* AI Observability */}
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={isActive('/admin/observability')}
              >
                <Link href="/admin/observability">
                  <Activity />
                  <span>AI Observability</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarContent>
      </Sidebar>

      <main className="flex-1 p-4 sm:p-6 lg:p-8 ml-0 md:ml-[16rem] group-data-[state=collapsed]/sidebar-wrapper:md:ml-[3rem] transition-all duration-200">
        {children}
      </main>
    </SidebarProvider>
  );
}
