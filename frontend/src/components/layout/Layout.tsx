import { Outlet } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';

export const Layout = ({ children }: { children?: ReactNode }) => (
  <div className="min-h-screen bg-slate-50">
    <Header />
    <div className="flex flex-col lg:flex-row">
      <Sidebar />
      <main className="flex-1 p-6 lg:p-8">
        <Outlet />
        {children}
      </main>
    </div>
    <BottomNav />
  </div>
);
