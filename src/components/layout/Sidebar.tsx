import { NavLink } from 'react-router-dom';
import { 
  ClipboardList, 
  Users, 
  LogOut, 
  Search, 
  X,
  UserPlus,
  UserRound
} from 'lucide-react';
import Swal from 'sweetalert2';
import { useApp } from '../../context/AppContext';

export const Sidebar = () => {
  const { 
    isSidebarOpen, 
    setIsSidebarOpen, 
    searchTerm, 
    setSearchTerm,
    user
  } = useApp();

  const handleLogout = async () => {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Failed to log out');
      window.location.reload();
    } catch (error) {
      console.error(error);
      await Swal.fire('خطأ!', 'تعذر تسجيل الخروج من النظام', 'error');
    }
  };

  const navItems = [
    { 
      name: 'Missions', 
      icon: ClipboardList, 
      path: '/missions', 
      label: 'المهام الرسمية',
      subItems: [
        { name: 'Monthly', path: '/missions?type=monthly', label: 'المهام الشهرية' },
        { name: 'Special', path: '/missions?type=special', label: 'المهام الخاصة' },
        { name: 'Registered', path: '/missions?view=history', label: 'المهمات المسجلة' },
      ]
    },
    { name: 'Employees', icon: Users, path: '/employees', label: 'قائمة الموظفين' },
    { name: 'Account', icon: UserRound, path: '/account', label: 'حسابي' },
    ...(user?.role === 'admin' ? [
      { name: 'UserManagement', icon: UserPlus, path: '/users', label: 'إدارة المستخدمين' },
    ] : []),
  ];

  return (
    <aside
      className={`fixed inset-y-0 right-0 z-[100] w-72 bg-white border-l border-obat-border flex flex-col shrink-0 transition-transform duration-300 transform lg:relative lg:translate-x-0 ${isSidebarOpen ? "translate-x-0 shadow-2xl" : "translate-x-full"}`}
    >
      <div className="h-20 border-b border-obat-border flex items-center justify-between px-6 gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white border border-obat-border rounded-xl flex items-center justify-center p-0.5">
            <img src="/logo.png" alt="شعار المؤسسة" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="font-bold text-sm text-obat-dark">
              برنامج تسيير المهام
            </h1>
            <p className="text-[10px] font-bold text-obat-teal uppercase tracking-wide leading-none">
              النظام الموحد
            </p>
          </div>
        </div>
        <button
          onClick={() => setIsSidebarOpen(false)}
          className="lg:hidden w-8 h-8 flex items-center justify-center bg-gray-50 rounded-lg text-gray-400 hover:text-red-500 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="p-4 space-y-1.5 flex-1 overflow-y-auto no-scrollbar">
        <p className="px-4 py-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
          القائمة الرئيسية
        </p>
        {navItems.map((item) => (
          <div key={item.path} className="space-y-1">
            <NavLink
              to={item.path}
              className={({ isActive }) => 
                `w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold transition-all duration-200 group ${
                  isActive
                    ? "bg-obat-blue/5 text-obat-blue border-r-4 border-obat-blue"
                    : "text-gray-500 hover:bg-gray-50"
                }`
              }
            >
              <div className="flex items-center gap-3">
                <item.icon className="w-5 h-5" />
                {item.label}
              </div>
            </NavLink>
            
            {item.subItems && (
              <div className="pr-10 space-y-1 mt-1">
                {item.subItems.map((sub) => (
                  <NavLink
                    key={sub.path}
                    to={sub.path}
                    className={({ isActive }) => 
                      `w-full flex items-center gap-3 px-4 py-2 rounded-lg text-[11px] font-bold transition-all duration-200 ${
                        isActive
                          ? "text-obat-blue bg-obat-blue/5"
                          : "text-gray-400 hover:text-gray-600 hover:bg-gray-50"
                      }`
                    }
                  >
                    <div className={`w-1.5 h-1.5 rounded-full ${window.location.search.includes(sub.path.split('?')[1]) ? 'bg-obat-blue' : 'bg-gray-300'}`} />
                    {sub.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-obat-border space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث سريع..."
            className="w-full bg-gray-50 border border-transparent rounded-xl py-2.5 pr-10 pl-3 text-xs focus:ring-1 focus:ring-obat-blue focus:bg-white transition-all outline-none"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <button
          onClick={handleLogout}
          className="w-full h-11 flex items-center justify-center gap-2 text-xs font-bold text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
        >
          <LogOut className="w-4 h-4" />
          تسجيل الخروج
        </button>
      </div>
    </aside>
  );
};
