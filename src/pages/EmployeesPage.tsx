import Swal from 'sweetalert2';
import { useState, useMemo, useEffect, useRef, type ChangeEvent } from 'react';
import { 
  UserPlus, 
  Edit2, 
  Trash2,
  Filter,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../context/AppContext';
import { Employee } from '../types';

export const EmployeesPage = () => {
  const { 
    employees, 
    refreshData, 
    searchTerm,
    user
  } = useApp();

  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [showEmpModal, setShowEmpModal] = useState(false);
  
  // Advanced Filter State
  const [showFilters, setShowFilters] = useState(false);
  const [filterDept, setFilterDept] = useState("all");
  const [filterPos, setFilterPos] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;
  const previousFilters = useRef({ searchTerm, filterDept, filterPos, filterStatus });
  
  // Sorting State
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>({ key: 'name', direction: 'asc' });

  const requestSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const [empForm, setEmpForm] = useState<Partial<Employee>>({
    name: "",
    position: "",
    department: "",
    type: "permanent",
    status: "available",
    registrationNumber: "",
    email: "",
    avatar: "",
    address: "",
    gender: "male",
    bloodGroup: "",
    phone: "",
    birthDate: "",
    hireDate: "",
    missionEligible: true,
  });

  // Dynamic filter options
  const departments = useMemo(() => ["all", ...new Set(employees.map(e => e.department))].filter(Boolean), [employees]);
  const positions = useMemo(() => ["all", ...new Set(employees.map(e => e.position))].filter(Boolean), [employees]);

  const filteredEmployeesForManagement = useMemo(() => {
    return employees.filter(
      (emp) => {
        const normalizedSearch = String(searchTerm || '').toLowerCase();
        const matchesSearch = String(emp.name || '').toLowerCase().includes(normalizedSearch) ||
                            String(emp.department || '').toLowerCase().includes(normalizedSearch) ||
                            String(emp.registrationNumber || '').toLowerCase().includes(normalizedSearch);
        
        const matchesDept = filterDept === "all" || emp.department === filterDept;
        const matchesPos = filterPos === "all" || emp.position === filterPos;
        const matchesStatus = filterStatus === "all" || emp.status === filterStatus;

        return matchesSearch && matchesDept && matchesPos && matchesStatus;
      }
    ).sort((a, b) => {
      if (!sortConfig) return 0;
      
      const key = sortConfig.key;
      let aValue: any = (a as any)[key] || "";
      let bValue: any = (b as any)[key] || "";

      if (typeof aValue === 'string') aValue = aValue.toLowerCase();
      if (typeof bValue === 'string') bValue = bValue.toLowerCase();

      if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [employees, searchTerm, filterDept, filterPos, filterStatus, sortConfig]);

  const activeFiltersCount = [filterDept, filterPos, filterStatus].filter(f => f !== "all").length;
  const totalPages = Math.max(1, Math.ceil(filteredEmployeesForManagement.length / pageSize));
  const pageEmployees = filteredEmployeesForManagement.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    const filtersChanged =
      previousFilters.current.searchTerm !== searchTerm ||
      previousFilters.current.filterDept !== filterDept ||
      previousFilters.current.filterPos !== filterPos ||
      previousFilters.current.filterStatus !== filterStatus;

    previousFilters.current = { searchTerm, filterDept, filterPos, filterStatus };
    setCurrentPage(page => filtersChanged ? 1 : Math.min(page, totalPages));
  }, [searchTerm, filterDept, filterPos, filterStatus, totalPages]);

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      void Swal.fire('ملف غير صالح', 'يرجى اختيار ملف صورة.', 'error');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      void Swal.fire('الصورة كبيرة جداً', 'يجب ألا يتجاوز حجم الصورة 5 ميغابايت.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === "string") {
        setEmpForm(previous => ({ ...previous, avatar: result }));
      } else {
        void Swal.fire('خطأ', 'تعذر قراءة ملف الصورة.', 'error');
      }
    };
    reader.onerror = () => {
      void Swal.fire('خطأ', 'تعذر قراءة ملف الصورة.', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveEmployee = async () => {
    if (!empForm.name || !empForm.department || !empForm.registrationNumber) {
      await Swal.fire('بيانات ناقصة', 'يرجى ملء جميع الحقول الإجبارية', 'warning');
      return;
    }

    const result = await Swal.fire({
      title: editingEmployee ? 'تأكيد التعديل' : 'تأكيد الإضافة',
      text: editingEmployee ? 'هل أنت متأكد من حفظ التعديلات على بيانات الموظف؟' : 'هل أنت متأكد من إضافة الموظف الجديد؟',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#0052cc',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'نعم، حفظ',
      cancelButtonText: 'إلغاء',
      reverseButtons: true
    });

    if (!result.isConfirmed) return;

    try {
      const payload = {
        ...empForm,
        blood_group: empForm.bloodGroup,
        birth_date: empForm.birthDate,
        hire_date: empForm.hireDate
      };

      if (editingEmployee) {
        await fetch(`/api/employees/${editingEmployee.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        const id = Math.random().toString(36).substr(2, 9);
        await fetch("/api/employees", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, id }),
        });
      }
      refreshData();
      setShowEmpModal(false);
      setEditingEmployee(null);
      Swal.fire({
        title: 'تم الحفظ!',
        text: 'تمت العملية بنجاح.',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
    } catch (error) {
      console.error(error);
      await Swal.fire('خطأ!', 'حدث خطأ أثناء حفظ بيانات الموظف', 'error');
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    const emp = employees.find((e) => e.id === id);
    
    const result = await Swal.fire({
      title: 'حذف الموظف',
      text: `هل أنت متأكد من حذف الموظف "${emp?.name}"؟ لا يمكن التراجع عن هذا الإجراء.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'نعم، حذف',
      cancelButtonText: 'إلغاء',
      reverseButtons: true
    });

    if (result.isConfirmed) {
      try {
        await fetch(`/api/employees/${id}`, { method: "DELETE" });
        refreshData();
        Swal.fire({
          title: 'تم الحذف!',
          text: 'تم حذف الموظف بنجاح.',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false
        });
      } catch (err) {
        console.error(err);
        Swal.fire('خطأ!', 'حدث خطأ أثناء الحذف', 'error');
      }
    }
  };

  return (
    <div className="flex-1 flex flex-col">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8">
        <div>
          <p className="text-xs text-obat-blue font-bold mb-1">الموارد البشرية</p>
          <h2 className="text-2xl md:text-3xl font-bold text-obat-dark tracking-tight">قاعدة بيانات الموظفين</h2>
        </div>
        <div className="flex flex-wrap gap-3 w-full md:w-auto">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`px-5 py-3 rounded-xl text-sm font-bold flex items-center gap-2 transition-all border ${
              showFilters || activeFiltersCount > 0 
                ? "bg-obat-blue text-white border-obat-blue" 
                : "bg-white text-gray-600 border-obat-border hover:bg-gray-50"
            }`}
          >
            <Filter className="w-4 h-4" />
            <span>تصفية النتائج</span>
            {activeFiltersCount > 0 && (
              <span className="w-5 h-5 bg-white text-obat-blue rounded-full flex items-center justify-center text-[10px] font-black mr-1">
                {activeFiltersCount}
              </span>
            )}
          </button>
          <button
            onClick={() => {
              setEditingEmployee(null);
              setEmpForm({
                name: "",
                position: "",
                department: "",
                type: "permanent",
                status: "available",
                registrationNumber: `REG-${Math.floor(Math.random() * 10000)}`,
                email: "",
                avatar: "",
                hireDate: "",
                missionEligible: true,
              });
              setShowEmpModal(true);
            }}
            className="flex-1 md:flex-none px-6 py-3 bg-obat-blue text-white rounded-xl text-sm font-bold shadow-lg shadow-obat-blue/20 hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
          >
            <UserPlus className="w-4 h-4" /> إضافة موظف جديد
          </button>
        </div>
      </header>

      <AnimatePresence>
        {showFilters && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden mb-8"
          >
            <div className="bg-white p-6 rounded-2xl border border-obat-border shadow-sm grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-500 pr-1">تصفية حسب القسم</label>
                <select 
                  value={filterDept} 
                  onChange={(e) => setFilterDept(e.target.value)}
                  className="w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white"
                >
                  <option value="all">كل الأقسام</option>
                  {departments.filter(d => d !== "all").map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-500 pr-1">تصفية حسب المنصب</label>
                <select 
                  value={filterPos} 
                  onChange={(e) => setFilterPos(e.target.value)}
                  className="w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white"
                >
                  <option value="all">كل المناصب</option>
                  {positions.filter(p => p !== "all").map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-500 pr-1">حالة الموظف</label>
                <select 
                  value={filterStatus} 
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white"
                >
                  <option value="all">الكل</option>
                  <option value="available">متاح</option>
                  <option value="on_mission">في مهمة</option>
                  <option value="on_leave">في عطلة</option>
                  <option value="inactive">غير نشط</option>
                </select>
              </div>
              {activeFiltersCount > 0 && (
                <div className="md:col-span-3 flex justify-end">
                  <button 
                    onClick={() => { setFilterDept("all"); setFilterPos("all"); setFilterStatus("all"); }}
                    className="text-[10px] font-bold text-red-500 hover:underline uppercase tracking-widest"
                  >
                    إعادة ضبط الفلاتر
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-white rounded-2xl border border-obat-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-obat-gray/50 border-b border-obat-border">
                {[
                  { label: 'الموظف', key: 'name' },
                  { label: 'المنصب', key: 'position' },
                  { label: 'القسم', key: 'department' },
                  { label: 'رقم التسجيل', key: 'registrationNumber' },
                  { label: 'العنوان', key: 'address' },
                  { label: 'زمرة الدم', key: 'bloodGroup' },
                ].map((col) => (
                  <th 
                    key={col.key}
                    onClick={() => requestSort(col.key)}
                    className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-obat-gray/80 transition-colors group/th"
                  >
                    <div className="flex items-center gap-2">
                      {col.label}
                      <div className="flex flex-col opacity-0 group-hover/th:opacity-100 transition-opacity">
                        <ChevronUp className={`w-2.5 h-2.5 -mb-1 ${sortConfig?.key === col.key && sortConfig.direction === 'asc' ? 'text-obat-blue' : 'text-gray-300'}`} />
                        <ChevronDown className={`w-2.5 h-2.5 ${sortConfig?.key === col.key && sortConfig.direction === 'desc' ? 'text-obat-blue' : 'text-gray-300'}`} />
                      </div>
                    </div>
                  </th>
                ))}
                <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider">الاتصال</th>
                <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obat-border">
              {pageEmployees.map((emp) => (
                <motion.tr 
                  layout 
                  key={emp.id} 
                  className="hover:bg-obat-gray/30 transition-colors group"
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      {emp.avatar ? (
                        <img src={emp.avatar} alt={emp.name} className="w-10 h-10 rounded-lg object-cover border border-obat-border" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-obat-blue/5 border border-obat-blue/10 flex items-center justify-center text-obat-blue font-bold text-sm">
                          {emp.name.charAt(0)}
                        </div>
                      )}
                      <span className="font-bold text-obat-dark text-sm">{emp.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-1 rounded uppercase">
                      {emp.position}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-xs font-bold text-obat-blue">{emp.department}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-xs font-mono text-gray-400">{emp.registrationNumber}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-xs text-gray-500 truncate max-w-[150px] block" title={emp.address}>{emp.address || '-'}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-center">
                    {emp.bloodGroup ? (
                      <span className="text-[10px] bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-black">{emp.bloodGroup}</span>
                    ) : '-'}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col gap-0.5">
                      {emp.phone && <span className="text-[10px] text-gray-500 font-bold">{emp.phone}</span>}
                      {emp.email && <span className="text-[10px] text-gray-400">{emp.email}</span>}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-center">
                    <div className="flex justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => { setEditingEmployee(emp); setEmpForm(emp); setShowEmpModal(true); }} 
                        className="p-2 hover:bg-white text-gray-400 hover:text-obat-blue rounded-lg transition-all shadow-sm border border-transparent hover:border-obat-border"
                        title="تعديل"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDeleteEmployee(emp.id)} 
                        className="p-2 hover:bg-white text-gray-400 hover:text-red-500 rounded-lg transition-all shadow-sm border border-transparent hover:border-obat-border"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </motion.tr>
              ))}
              {filteredEmployeesForManagement.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-gray-400 font-bold text-sm">
                    لا يوجد موظفون يطابقون معايير البحث
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-4 px-2">
        <p className="text-xs text-gray-500 font-bold">
          عرض {filteredEmployeesForManagement.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}
          {' - '}
          {Math.min(currentPage * pageSize, filteredEmployeesForManagement.length)}
          {' من '}
          {filteredEmployeesForManagement.length} موظف
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
            disabled={currentPage === 1}
            className="px-4 py-2 rounded-lg text-xs font-bold border border-obat-border bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            السابق
          </button>
          <span className="text-xs font-bold text-gray-500">{currentPage} / {totalPages}</span>
          <button
            onClick={() => setCurrentPage(page => Math.min(totalPages, page + 1))}
            disabled={currentPage === totalPages || filteredEmployeesForManagement.length === 0}
            className="px-4 py-2 rounded-lg text-xs font-bold border border-obat-border bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            التالي
          </button>
        </div>
      </div>

       <AnimatePresence>
        {showEmpModal && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto p-2 sm:p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowEmpModal(false)} className="absolute inset-0 bg-obat-dark/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="relative z-10 flex max-h-[calc(100vh-1rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-obat-border bg-white shadow-2xl sm:max-h-[calc(100vh-2rem)]">
              <header className="flex shrink-0 items-center justify-between border-b border-obat-border px-5 py-4 sm:px-7">
                <div>
                  <h2 className="text-lg font-bold text-obat-dark sm:text-xl">{editingEmployee ? "تعديل بيانات الموظف" : "إضافة موظف جديد"}</h2>
                  <p className="mt-1 text-xs text-gray-400">أدخل المعلومات الأساسية والاختيارية للموظف</p>
                </div>
              </header>
              <div className="space-y-6 overflow-y-auto p-5 text-right sm:p-7">
                  <div className="flex items-center gap-4 rounded-xl border border-obat-border bg-obat-gray/50 p-4">
                    {empForm.avatar ? (
                      <img src={empForm.avatar} alt="صورة الموظف" className="h-16 w-16 rounded-xl border border-obat-border object-cover sm:h-20 sm:w-20" />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-obat-blue/10 bg-obat-blue/5 text-2xl font-bold text-obat-blue sm:h-20 sm:w-20">
                        {empForm.name?.charAt(0) || "؟"}
                      </div>
                    )}
                    <div className="space-y-2">
                      <label className="inline-flex cursor-pointer px-4 py-2 bg-obat-gray text-obat-dark rounded-lg text-xs font-bold hover:bg-gray-200 transition-all">
                        اختيار صورة
                        <input type="file" accept="image/*" onChange={handlePhotoChange} className="sr-only" />
                      </label>
                      {empForm.avatar && (
                        <button type="button" onClick={() => setEmpForm(previous => ({ ...previous, avatar: "" }))} className="block text-xs font-bold text-red-500 hover:underline">
                          حذف الصورة
                        </button>
                      )}
                      <p className="text-[10px] text-gray-400">صورة بصيغة مناسبة، بحد أقصى 5 ميغابايت</p>
                    </div>
                  </div>
                  <section className="space-y-4">
                    <h3 className="border-b border-obat-border pb-2 text-sm font-bold text-obat-dark">المعلومات الأساسية</h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 pr-1">الاسم الكامل</label>
                      <input type="text" placeholder="الاسم واللقب" value={empForm.name} onChange={(e) => setEmpForm(p => ({ ...p, name: e.target.value }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 pr-1">الوظيفة</label>
                      <input type="text" placeholder="المنصب الوظيفي" value={empForm.position} onChange={(e) => setEmpForm(p => ({ ...p, position: e.target.value }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 pr-1">المركز / المؤسسة</label>
                      <select value={empForm.department} onChange={(e) => setEmpForm(p => ({ ...p, department: e.target.value }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all">
                        <option value="">اختر المركز</option>
                        {(user?.sectors || []).map((sector: string) => (
                          <option key={sector} value={sector}>{sector}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 pr-1">رقم التسجيل المكتبي</label>
                      <input type="text" placeholder="رقم الملف أو التسجيل" value={empForm.registrationNumber} onChange={(e) => setEmpForm(p => ({ ...p, registrationNumber: e.target.value }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all" />
                    </div>
                    </div>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-obat-gray p-3">
                      <input
                        type="checkbox"
                        checked={empForm.missionEligible !== false}
                        onChange={(e) => setEmpForm(p => ({ ...p, missionEligible: e.target.checked }))}
                        className="mt-0.5 h-4 w-4 rounded border-gray-300 text-obat-blue focus:ring-obat-blue"
                      />
                      <span>
                        <span className="block text-xs font-bold text-obat-dark">مسموح له بالقيام بمهام</span>
                        <span className="mt-1 block text-[10px] text-gray-500">عند إلغاء التحديد، لن يظهر الموظف في قائمة اختيار المهمة.</span>
                      </span>
                    </label>
                  </section>

                  <section className="space-y-4 rounded-2xl border border-obat-border p-4 sm:p-5">
                    <div>
                      <h3 className="text-sm font-bold text-obat-dark">معلومات إضافية</h3>
                      <p className="mt-1 text-[10px] text-gray-400">هذه المعلومات اختيارية</p>
                    </div>
                    
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 pr-1">رقم الهاتف</label>
                        <input type="tel" placeholder="06..." value={empForm.phone} onChange={(e) => setEmpForm(p => ({ ...p, phone: e.target.value }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 pr-1">البريد الإلكتروني</label>
                        <input type="email" placeholder="example@mail.com" value={empForm.email} onChange={(e) => setEmpForm(p => ({ ...p, email: e.target.value }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 pr-1">الجنس</label>
                        <select value={empForm.gender} onChange={(e) => setEmpForm(p => ({ ...p, gender: e.target.value as any }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all">
                          <option value="male">ذكر</option>
                          <option value="female">أنثى</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 pr-1">زمرة الدم</label>
                        <input type="text" placeholder="مثلا: A+" value={empForm.bloodGroup} onChange={(e) => setEmpForm(p => ({ ...p, bloodGroup: e.target.value }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 pr-1">تاريخ الميلاد</label>
                        <input type="date" value={empForm.birthDate || ""} onChange={(e) => setEmpForm(p => ({ ...p, birthDate: e.target.value }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 pr-1">تاريخ الدخول إلى المؤسسة</label>
                        <input type="date" value={empForm.hireDate || ""} onChange={(e) => setEmpForm(p => ({ ...p, hireDate: e.target.value }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all" />
                      </div>
                    </div>
                    <div className="mt-4 space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 pr-1">العنوان الشخصي</label>
                      <input type="text" placeholder="عنوان السكن" value={empForm.address} onChange={(e) => setEmpForm(p => ({ ...p, address: e.target.value }))} className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all" />
                    </div>
                  </section>
              </div>
              <div className="flex shrink-0 gap-3 border-t border-obat-border bg-white px-5 py-4 sm:px-7">
                    <button onClick={() => setShowEmpModal(false)} className="flex-1 rounded-xl bg-gray-100 py-3 text-sm font-bold text-gray-600 transition-all hover:bg-gray-200">إلغاء</button>
                    <button onClick={handleSaveEmployee} className="flex-1 rounded-xl bg-obat-blue py-3 text-sm font-bold text-white shadow-lg shadow-obat-blue/20 transition-all hover:bg-blue-700">حفظ البيانات</button>
                  </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
