import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Employee, Mission, Notification } from '../types';

interface AppContextType {
  user: any;
  setUser: React.Dispatch<React.SetStateAction<any>>;
  loading: boolean;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  employees: Employee[];
  setEmployees: React.Dispatch<React.SetStateAction<Employee[]>>;
  missions: Mission[];
  setMissions: React.Dispatch<React.SetStateAction<Mission[]>>;
  notifications: Notification[];
  setNotifications: React.Dispatch<React.SetStateAction<Notification[]>>;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  refreshData: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const latestMissionFetchId = useRef(0);

  useEffect(() => {
    let active = true;
    localStorage.removeItem('user');

    fetch('/api/auth/me')
      .then(async (res) => {
        if (!res.ok) throw new Error('No active session');
        return res.json();
      })
      .then((authenticatedUser) => {
        if (active) setUser(authenticatedUser);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const fetchEmployees = async () => {
    try {
      const res = await fetch("/api/employees");
      const data = await res.json();
      
      setEmployees(data.filter((emp: Employee) => user.sectors.includes(emp.department)));
    } catch (e) {
      console.error(e);
    }
  };

  const fetchMissions = async () => {
    const requestId = ++latestMissionFetchId.current;
    try {
      const res = await fetch("/api/missions");
      if (!res.ok) throw new Error("Failed to fetch missions");
      const data = await res.json();

      if (requestId === latestMissionFetchId.current) {
        setMissions(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/notifications/${user.id}`);
      const data = await res.json();
      setNotifications(data);
    } catch (err) {
      console.error(err);
    }
  };

  const markNotificationRead = async (id: string) => {
    try {
      await fetch(`/api/notifications/${id}/read`, { method: "PUT" });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
      );
    } catch (err) {
      console.error(err);
    }
  };

  const markAllNotificationsRead = async () => {
    if (!user) return;
    try {
      await fetch("/api/notifications/mark-all-read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      console.error(err);
    }
  };

  const checkDeadlines = async () => {
    if (!user) return;
    try {
      await fetch("/api/notifications/check-deadlines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      fetchNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  const refreshData = () => {
    fetchEmployees();
    fetchMissions();
    fetchNotifications();
  };

  useEffect(() => {
    if (user) {
      refreshData();
      const interval = setInterval(checkDeadlines, 1000 * 60 * 10);
      return () => clearInterval(interval);
    }
  }, [user]);

  const value = {
    user,
    setUser,
    loading,
    setLoading,
    employees,
    setEmployees,
    missions,
    setMissions,
    notifications,
    setNotifications,
    searchTerm,
    setSearchTerm,
    isSidebarOpen,
    setIsSidebarOpen,
    markNotificationRead,
    markAllNotificationsRead,
    refreshData
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
