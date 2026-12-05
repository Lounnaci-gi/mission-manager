import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { NotificationBell } from '../notifications/NotificationBell';
import { Menu } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { motion, AnimatePresence } from 'motion/react';

export const MainLayout = () => {
  const { 
    isSidebarOpen, 
    setIsSidebarOpen, 
    notifications,
    markNotificationRead,
    markAllNotificationsRead
  } = useApp();
  
  const [showNotifications, setShowNotifications] = React.useState(false);

  return (
    <div
      className="flex h-screen bg-obat-gray text-obat-dark overflow-hidden font-sans relative obat-grid"
      dir="rtl"
    >
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-obat-dark/40 backdrop-blur-sm z-[90] lg:hidden"
          />
        )}
      </AnimatePresence>

      <Sidebar />

      <main className="flex-1 flex flex-col overflow-hidden relative">
        <header className="lg:hidden h-16 bg-white border-b border-obat-border flex items-center justify-between px-6 shrink-0 z-50">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-white border border-obat-border rounded-lg flex items-center justify-center p-0.5">
              <img src="/logo.png" alt="شعار المؤسسة" className="w-full h-full object-contain" />
            </div>
            <h1 className="font-bold text-base tracking-tight text-obat-dark">
              برنامج تسيير المهام
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell
              notifications={notifications}
              show={showNotifications}
              setShow={setShowNotifications}
              onRead={markNotificationRead}
              onReadAll={markAllNotificationsRead}
            />
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="w-10 h-10 flex items-center justify-center bg-gray-50 rounded-xl text-obat-blue hover:bg-gray-100 transition-colors shadow-sm"
            >
              <Menu className="w-6 h-6" />
            </button>
          </div>
        </header>
        
        <header className="hidden lg:flex h-20 items-center justify-end px-10 shrink-0 z-50 bg-white/50 backdrop-blur-md border-b border-obat-border/50">
           <NotificationBell
              notifications={notifications}
              show={showNotifications}
              setShow={setShowNotifications}
              onRead={markNotificationRead}
              onReadAll={markAllNotificationsRead}
            />
        </header>

        <div className="flex-1 flex flex-col p-8 overflow-y-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
};
