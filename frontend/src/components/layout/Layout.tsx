import { Outlet } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { ToastViewport } from '../ui/useToast';

export const Layout = ({ children }: { children?: ReactNode }) => (
  <div className="min-h-screen">
    <a id="skip-link" href="#main-content">
      Skip to main content
    </a>
    <Header />
    <div className="flex flex-col lg:flex-row">
      <Sidebar />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 px-6 py-8 lg:px-12 pb-24 lg:pb-8 max-w-6xl mx-auto w-full"
      >
        <Outlet />
        {children}
      </main>
    </div>
    <BottomNav />
    <ToastViewport />
  </div>
);
