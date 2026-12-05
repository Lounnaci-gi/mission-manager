import React, { useState } from 'react';
import { motion } from 'motion/react';
import Swal from 'sweetalert2';
import { useApp } from '../context/AppContext';

export const LoginPage = () => {
  const { setUser, setLoading, loading } = useApp();
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [selectedSectors, setSelectedSectors] = useState<string[]>([]);
  const [availableSectors, setAvailableSectors] = useState<string[]>([]);
  const [sectorsLoading, setSectorsLoading] = useState(false);
  const [registrationEnabled, setRegistrationEnabled] = useState(false);

  React.useEffect(() => {
    fetch('/api/auth/registration-status')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to check registration status');
        return res.json();
      })
      .then((data) => setRegistrationEnabled(data.enabled === true))
      .catch((error) => {
        console.error('Registration status error:', error);
        setRegistrationEnabled(false);
      });
  }, []);

  React.useEffect(() => {
    if (authMode === "register") {
      setSectorsLoading(true);
      console.log("Fetching sectors...");
      fetch("/api/sectors")
        .then(res => {
          if (!res.ok) throw new Error("Failed to fetch sectors");
          return res.json();
        })
        .then(data => {
          console.log("Sectors received:", data.length);
          setAvailableSectors(data);
        })
        .catch(err => {
          console.error("Sectors fetch error:", err);
          void Swal.fire('خطأ!', 'تعذر تحميل قائمة القطاعات', 'error');
        })
        .finally(() => setSectorsLoading(false));
    }
  }, [authMode]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const url = authMode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          email: username, 
          password,
          sectors: authMode === "register" ? selectedSectors : undefined
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setUser(data);
    } catch (error: any) {
      console.error(error);
      if (error.message === 'Registration is closed') {
        setRegistrationEnabled(false);
        setAuthMode('login');
        await Swal.fire('التسجيل مغلق', 'تم إنشاء حساب للنظام بالفعل.', 'warning');
      } else {
        const message = error.message === "Unauthorized" || error.message === "Invalid credentials"
          ? "بيانات الدخول غير صحيحة"
          : "حدث خطأ في الاتصال بالخادم";
        await Swal.fire('تعذر تسجيل الدخول', message, 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const toggleSector = (sector: string) => {
    setSelectedSectors(prev => 
      prev.includes(sector) ? prev.filter(s => s !== sector) : [...prev, sector]
    );
  };

  const selectAllSectors = () => {
    if (selectedSectors.length === availableSectors.length) {
      setSelectedSectors([]);
    } else {
      setSelectedSectors(availableSectors);
    }
  };

  return (
    <div className="h-screen w-full flex items-center justify-center bg-obat-gray font-sans obat-grid" dir="rtl">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white p-10 rounded-2xl shadow-xl border border-obat-border max-w-md w-full text-center space-y-8"
      >
        <div className="w-16 h-16 bg-white border border-obat-border rounded-xl mx-auto flex items-center justify-center shadow-lg shadow-obat-blue/10 p-1">
          <img src="/logo.png" alt="شعار المؤسسة" className="w-full h-full object-contain" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-obat-dark tracking-tight">برنامج تسيير المهام</h1>
          <p className="text-gray-500 text-sm">
            {authMode === "login" ? "تسجيل الدخول للوصول إلى لوحة التحكم" : "إنشاء حساب مسير جديد"}
          </p>
        </div>

        <form onSubmit={handleAuth} className="space-y-5 text-right overflow-y-auto max-h-[60vh] pr-1">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-obat-dark/60 pr-1">اسم المستخدم</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-white border border-obat-border rounded-xl p-3 text-sm focus:ring-2 focus:ring-obat-blue focus:border-obat-blue outline-none transition-all text-left"
              placeholder="Nom d'utilisateur"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-obat-dark/60 pr-1">كلمة المرور</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-white border border-obat-border rounded-xl p-3 text-sm focus:ring-2 focus:ring-obat-blue focus:border-obat-blue outline-none transition-all text-left"
              placeholder="••••••••"
            />
          </div>

          {authMode === "register" && (
            <div className="space-y-2">
              <div className="flex justify-between items-center pr-1">
                <label className="text-xs font-bold text-obat-dark/60 block">تحديد القطاعات (Secteurs)</label>
                <button 
                  type="button"
                  onClick={selectAllSectors}
                  className="text-[10px] font-bold text-obat-blue hover:underline"
                >
                  {selectedSectors.length === availableSectors.length ? "إلغاء الكل" : "تحديد الكل"}
                </button>
              </div>
              
              <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto p-2 border border-obat-border rounded-xl bg-gray-50/50">
                {sectorsLoading ? (
                  <div className="py-8 text-center text-xs text-gray-400 font-bold">جاري تحميل القطاعات...</div>
                ) : availableSectors.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-400 font-bold">لم يتم العثور على قطاعات</div>
                ) : (
                  availableSectors.map(sector => (
                    <button
                      key={sector}
                      type="button"
                      onClick={() => toggleSector(sector)}
                      className={`flex items-center gap-2 p-2.5 rounded-lg text-xs transition-all text-right ${
                        selectedSectors.includes(sector)
                          ? "bg-obat-blue text-white shadow-md shadow-obat-blue/10"
                          : "bg-white text-gray-600 hover:bg-gray-100 border border-obat-border"
                      }`}
                    >
                      <div className={`w-3.5 h-3.5 rounded-md border flex items-center justify-center flex-shrink-0 ${
                        selectedSectors.includes(sector) ? 'border-white bg-white text-obat-blue' : 'border-gray-300'
                      }`}>
                        {selectedSectors.includes(sector) && <div className="w-2 h-2 bg-obat-blue rounded-sm" />}
                      </div>
                      <span className="truncate">{sector}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-obat-blue text-white rounded-xl text-sm font-bold shadow-lg shadow-obat-blue/20 hover:bg-blue-700 transition-all active:scale-[0.98] disabled:opacity-50 disabled:grayscale"
          >
            {loading ? "جاري التحميل..." : authMode === "login" ? "دخول" : "إنشاء حساب"}
          </button>
        </form>

        {registrationEnabled && (
          <div className="pt-4 border-t border-obat-border">
            <button
              onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}
              className="text-xs font-bold text-obat-blue hover:underline"
            >
              {authMode === "login" ? "ليس لديك حساب؟ سجل الآن" : "لديك حساب بالفعل؟ سجل دخولك"}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};
