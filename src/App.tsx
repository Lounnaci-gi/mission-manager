import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { MainLayout } from './components/layout/MainLayout';
import { MissionsPage } from './pages/MissionsPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { LoginPage } from './pages/LoginPage';
import { UsersPage } from './pages/UsersPage';
import { AccountPage } from './pages/AccountPage';

const AppRoutes = () => {
  const { user, loading } = useApp();

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-white">
        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<Navigate to="/missions" replace />} />
        <Route path="/missions" element={<MissionsPage />} />
        <Route path="/employees" element={<EmployeesPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/users" element={user.role === 'admin' ? <UsersPage /> : <Navigate to="/missions" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/missions" replace />} />
    </Routes>
  );
};

export default function App() {
  return (
    <AppProvider>
      <Router>
        <AppRoutes />
      </Router>
    </AppProvider>
  );
}
