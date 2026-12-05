import Swal from 'sweetalert2';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Filter, 
  Printer, 
  Trash2,
  Clock,
  Activity,
  CheckCircle2,
  XCircle,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { motion } from 'motion/react';
import { format, endOfMonth, parseISO, startOfMonth } from 'date-fns';
import { useApp } from '../context/AppContext';
import { Mission } from '../types';
import { MissionA4 } from '../components/missions/MissionA4';

const getMonthRange = (date: Date) => ({
  startDate: format(startOfMonth(date), "yyyy-MM-dd"),
  endDate: format(endOfMonth(date), "yyyy-MM-dd"),
});

const dateRangesOverlap = (
  startA: string,
  endA: string | undefined,
  indefiniteA: boolean | undefined,
  startB: string,
  endB: string | undefined,
  indefiniteB: boolean | undefined,
) => {
  const endOfRangeA = indefiniteA || !endA ? "9999-12-31" : endA;
  const endOfRangeB = indefiniteB || !endB ? "9999-12-31" : endB;
  return startA <= endOfRangeB && startB <= endOfRangeA;
};

export const MissionsPage = () => {
  const [searchParams] = useSearchParams();
  const typeParam = searchParams.get('type');

  const { 
    user, 
    employees, 
    missions, 
    refreshData, 
    searchTerm,
    setLoading
  } = useApp();

  const [missionSubTab, setMissionSubTab] = useState<"create" | "history">("create");
  const [createStep, setCreateStep] = useState<1 | 2>(1);
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [missionData, setMissionData] = useState<Partial<Mission>>({
    type: (typeParam as any) || "monthly",
    nature: "",
    locations: [],
    transportMode: "service_car",
    ...getMonthRange(new Date()),
    isIndefinite: false,
    status: "planned",
    notes: "",
  });

  // Update mission type if param changes when in "create" tab
  useEffect(() => {
    if (typeParam && (typeParam === 'monthly' || typeParam === 'special')) {
      const isMonthly = typeParam === 'monthly';
      const now = new Date();
      setMissionData(p => ({
        ...p,
        type: typeParam as any,
        isIndefinite: isMonthly ? false : p.isIndefinite,
        ...(isMonthly ? getMonthRange(now) : {}),
      }));
    }
  }, [typeParam]);

  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>("all");
  const [historyTypeFilter, setHistoryTypeFilter] = useState<string>(typeParam || "all");
  const [showEmployeeFilters, setShowEmployeeFilters] = useState(false);
  const [employeeDeptFilter, setEmployeeDeptFilter] = useState("all");
  const [employeePositionFilter, setEmployeePositionFilter] = useState("all");
  const [employeeStatusFilter, setEmployeeStatusFilter] = useState("all");
  const [employeePage, setEmployeePage] = useState(1);
  const employeePageSize = 20;
  const previousEmployeeFilters = useRef({
    searchTerm,
    employeeDeptFilter,
    employeePositionFilter,
    employeeStatusFilter,
  });

  useEffect(() => {
    if (typeParam) {
      setHistoryTypeFilter(typeParam);
    }
  }, [typeParam]);

  const [printingMission, setPrintingMission] = useState<Mission | null>(null);
  const [isCustomTransport, setIsCustomTransport] = useState(false);
  const [isCustomNature, setIsCustomNature] = useState(false);

  // Sorting State
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>({ key: 'name', direction: 'asc' });

  const requestSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const missionEligibleEmployees = useMemo(
    () => employees.filter(emp =>
      emp.missionEligible !== false &&
      emp.status !== "inactive" &&
      emp.type !== "intern" &&
      emp.type !== "retired"
    ),
    [employees],
  );
  const employeeDepartments = useMemo(
    () => [...new Set(missionEligibleEmployees.map(emp => emp.department).filter(Boolean))].sort(),
    [missionEligibleEmployees],
  );
  const employeePositions = useMemo(
    () => [...new Set(missionEligibleEmployees.map(emp => emp.position).filter(Boolean))].sort(),
    [missionEligibleEmployees],
  );
  const activeEmployeeFiltersCount = [
    employeeDeptFilter,
    employeePositionFilter,
    employeeStatusFilter,
  ].filter(filter => filter !== "all").length;

  const filteredEmployeesForMissions = useMemo(() => {
    return missionEligibleEmployees.filter(
      (emp) =>
        (emp.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.department.toLowerCase().includes(searchTerm.toLowerCase())) &&
        (employeeDeptFilter === "all" || emp.department === employeeDeptFilter) &&
        (employeePositionFilter === "all" || emp.position === employeePositionFilter) &&
        (employeeStatusFilter === "all" || emp.status === employeeStatusFilter),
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
  }, [missionEligibleEmployees, searchTerm, employeeDeptFilter, employeePositionFilter, employeeStatusFilter, sortConfig]);

  const employeeTotalPages = Math.max(1, Math.ceil(filteredEmployeesForMissions.length / employeePageSize));
  const employeesOnPage = filteredEmployeesForMissions.slice(
    (employeePage - 1) * employeePageSize,
    employeePage * employeePageSize,
  );

  useEffect(() => {
    const filtersChanged =
      previousEmployeeFilters.current.searchTerm !== searchTerm ||
      previousEmployeeFilters.current.employeeDeptFilter !== employeeDeptFilter ||
      previousEmployeeFilters.current.employeePositionFilter !== employeePositionFilter ||
      previousEmployeeFilters.current.employeeStatusFilter !== employeeStatusFilter;

    previousEmployeeFilters.current = {
      searchTerm,
      employeeDeptFilter,
      employeePositionFilter,
      employeeStatusFilter,
    };
    setEmployeePage(page => filtersChanged ? 1 : Math.min(page, employeeTotalPages));
  }, [searchTerm, employeeDeptFilter, employeePositionFilter, employeeStatusFilter, employeeTotalPages]);

  const filteredMissions = useMemo(() => {
    return missions
      .filter((m) => {
        const matchesSearch =
          m.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          m.reference.toLowerCase().includes(searchTerm.toLowerCase()) ||
          m.nature.toLowerCase().includes(searchTerm.toLowerCase());

        const matchesStatus =
          historyStatusFilter === "all" || m.status === historyStatusFilter;

        const matchesType = 
          historyTypeFilter === "all" || m.type === historyTypeFilter;

        return matchesSearch && matchesStatus && matchesType;
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
  }, [missions, searchTerm, historyStatusFilter, historyTypeFilter]);

  const handleCreateMission = async () => {
    if (selectedEmployees.length === 0) {
      await Swal.fire('تنبيه', 'الرجاء اختيار موظف واحد على الأقل', 'warning');
      return;
    }
    if (!missionData.nature) {
      await Swal.fire('تنبيه', 'الرجاء إدخال طبيعة المهمة', 'warning');
      return;
    }
    if (!missionData.startDate) {
      await Swal.fire('تنبيه', 'الرجاء تحديد تاريخ البدء', 'warning');
      return;
    }
    if (!missionData.isIndefinite) {
      if (!missionData.endDate || parseISO(missionData.startDate) > parseISO(missionData.endDate)) {
        await Swal.fire('تاريخ غير صالح', 'تاريخ البدء لا يمكن أن يكون بعد تاريخ الانتهاء', 'warning');
        return;
      }
    }
    const missionDates = missionData.type === "monthly"
      ? getMonthRange(parseISO(missionData.startDate))
      : { startDate: missionData.startDate, endDate: missionData.endDate };

    const overlappingMissions = selectedEmployees.flatMap(employeeId => {
      const employee = employees.find(item => item.id === employeeId);
      const mission = missions.find(item =>
        item.employeeId === employeeId &&
        item.type === missionData.type &&
        dateRangesOverlap(
          missionDates.startDate,
          missionDates.endDate,
          missionData.isIndefinite,
          item.startDate,
          item.endDate,
          item.isIndefinite,
        )
      );
      return mission ? [{ mission, employeeName: employee?.name || mission.employeeName }] : [];
    });
    if (overlappingMissions.length > 0) {
      const conflictDetails = overlappingMissions
        .map(({ mission, employeeName }) => `${employeeName} (${mission.reference})`)
        .join('، ');
      await Swal.fire(
        'تعارض في مواعيد المهمات',
        `لا يمكن للموظف نفسه الحصول على مهمتين من النوع نفسه خلال فترات متداخلة: ${conflictDetails}`,
        'warning'
      );
      return;
    }

    const result = await Swal.fire({
      title: 'تأكيد إصدار المهمة',
      text: `هل أنت متأكد من إصدار أمر بمهمة رسمية لـ ${selectedEmployees.length} موظف(ين)؟`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#0052cc',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'نعم، إصدار',
      cancelButtonText: 'إلغاء',
      reverseButtons: true
    });

    if (!result.isConfirmed) return;

    setLoading(true);
    try {
      const currentYear = new Date().getFullYear();
      const currentYearMissions = missions.filter(m => m.reference && m.reference.endsWith(`/${currentYear}`));
      
      let lastNumber = 0;
      currentYearMissions.forEach(m => {
        const parts = m.reference.split('/');
        if (parts.length === 2) {
          const num = parseInt(parts[0]);
          if (!isNaN(num) && num > lastNumber) {
            lastNumber = num;
          }
        }
      });

      let currentSequence = lastNumber;

      for (const empId of selectedEmployees) {
        const emp = employees.find((e) => e.id === empId);
        if (!emp) continue;

        currentSequence++;
        const id = Math.random().toString(36).substr(2, 9);
        const missionRef = `${currentSequence.toString().padStart(5, '0')}/${currentYear}`;

        const response = await fetch("/api/missions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...missionData,
            ...missionDates,
            isIndefinite: missionData.type === "monthly" ? false : missionData.isIndefinite,
            id,
            employeeId: empId,
            employeeName: emp.name,
            employeePosition: emp.position,
            reference: missionRef,
            createdAt: new Date().toISOString(),
            status: "planned",
            userId: user.id,
          }),
        });
        if (response.status === 409) {
          const error = await response.json();
          await Swal.fire('تعارض في مواعيد المهمات', error.error, 'warning');
          return;
        }
        if (response.status === 403) {
          const error = await response.json();
          await Swal.fire('غير مسموح بإصدار المهمة', error.error, 'warning');
          return;
        }
        if (!response.ok) {
          throw new Error('Failed to create mission');
        }
      }
      refreshData();
      setSelectedEmployees([]);
      setCreateStep(1);
      await Swal.fire({
        title: 'تم إنشاء المهمات بنجاح',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
    } catch (error) {
      console.error(error);
      await Swal.fire('خطأ!', 'حدث خطأ أثناء حفظ المهمة', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = (mission?: Mission) => {
    if (mission) {
      setPrintingMission(mission);
      setTimeout(() => {
        window.print();
        setPrintingMission(null);
      }, 100);
    } else {
      window.print();
    }
  };


  const handleDeleteMission = async (id: string) => {
    const result = await Swal.fire({
      title: 'حذف المهمة',
      text: 'هل أنت متأكد من رغبتك في حذف هذه المهمة نهائياً؟ لا يمكن التراجع عن هذا الإجراء.',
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
        await fetch(`/api/missions/${id}`, { method: "DELETE" });
        refreshData();
        Swal.fire({
          title: 'تم الحذف!',
          text: 'تم حذف المهمة بنجاح.',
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

  const handleStatusChange = async (id: string, newStatus: string) => {
    const statusLabels: Record<string, string> = {
      planned: "مخطط لها",
      active: "قيد التنفيذ",
      completed: "منتهية",
      cancelled: "ملغاة"
    };

    const result = await Swal.fire({
      title: 'تغيير حالة المهمة',
      text: `هل أنت متأكد من تغيير حالة المهمة إلى "${statusLabels[newStatus]}"؟`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#0052cc',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'نعم، تغيير',
      cancelButtonText: 'إلغاء',
      reverseButtons: true
    });

    if (result.isConfirmed) {
      try {
        await fetch(`/api/missions/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus, userId: user.id }),
        });
        refreshData();
        Swal.fire({
          title: 'تم التحديث!',
          text: 'تم تغيير حالة المهمة بنجاح.',
          icon: 'success',
          timer: 1500,
          showConfirmButton: false
        });
      } catch (err) {
        console.error(err);
        Swal.fire('خطأ!', 'حدث خطأ أثناء التحديث', 'error');
      }
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'planned': return <Clock className="w-3 h-3 text-amber-500" />;
      case 'active': return <Activity className="w-3 h-3 text-obat-teal" />;
      case 'completed': return <CheckCircle2 className="w-3 h-3 text-green-500" />;
      case 'cancelled': return <XCircle className="w-3 h-3 text-red-500" />;
      default: return null;
    }
  };

  return (
    <div className="flex-1 flex flex-col p-8 overflow-y-auto no-scrollbar">
      {printingMission && (
        <div className="fixed inset-0 z-[300] bg-white pointer-events-none">
          <MissionA4 mission={printingMission} />
        </div>
      )}

      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-10">
        <div>
          <p className="text-xs text-obat-blue font-bold mb-1">
            {missionSubTab === "create" ? "إنشاء طلب نجدة" : "سجلات النظام"}
          </p>
          <h2 className="text-2xl md:text-3xl font-bold text-obat-dark tracking-tight">
            {missionSubTab === "create" ? "إصدار أمر بمهمة رسمية" : "سجل المهمات الرسمية المتوفرة"}
          </h2>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
          <div className="flex bg-white p-1 rounded-xl border border-obat-border shadow-sm gap-1">
            <button
              onClick={() => setMissionSubTab("create")}
              className={`flex-1 sm:flex-none px-6 py-2 rounded-lg text-xs font-bold transition-all ${
                missionSubTab === "create"
                  ? "bg-obat-blue text-white shadow-md shadow-obat-blue/20"
                  : "text-gray-400 hover:text-obat-blue"
              }`}
            >
              مهمة جديدة
            </button>
            <button
              onClick={() => setMissionSubTab("history")}
              className={`flex-1 sm:flex-none px-6 py-2 rounded-lg text-xs font-bold transition-all ${
                missionSubTab === "history"
                  ? "bg-obat-blue text-white shadow-md shadow-obat-blue/20"
                  : "text-gray-400 hover:text-obat-blue"
              }`}
            >
              السجل الكامل
            </button>
          </div>
          {missionSubTab === "create" && createStep === 2 && (
            <div className="flex gap-2">
              <button
                onClick={() => setCreateStep(1)}
                className="px-6 py-3 bg-obat-gray text-gray-600 rounded-xl text-sm font-bold hover:bg-gray-200 transition-all flex items-center gap-2"
              >
                السابق
              </button>
              <button
                onClick={handleCreateMission}
                disabled={selectedEmployees.length === 0}
                className="px-8 py-3 bg-obat-blue text-white rounded-xl text-sm font-bold shadow-lg shadow-obat-blue/20 hover:bg-blue-700 transition-all disabled:opacity-50 disabled:grayscale flex items-center justify-center gap-2"
              >
                حفظ وإصدار ({selectedEmployees.length})
              </button>
            </div>
          )}
          {missionSubTab === "create" && createStep === 1 && (
            <button
              onClick={() => setCreateStep(2)}
              disabled={selectedEmployees.length === 0}
              className="px-8 py-3 bg-obat-blue text-white rounded-xl text-sm font-bold shadow-lg shadow-obat-blue/20 hover:bg-blue-700 transition-all disabled:opacity-50 disabled:grayscale flex items-center justify-center gap-2"
            >
              الخطوة التالية ({selectedEmployees.length})
            </button>
          )}
        </div>
      </header>

      {missionSubTab === "create" ? (
        <div className="space-y-8">
          {createStep === 1 ? (
            <div className="space-y-6">
              <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-obat-border shadow-sm">
                <div>
                  <h3 className="text-lg font-bold text-obat-dark tracking-tight">الخطوة 1: اختيار الموظفين</h3>
                  <p className="text-xs text-gray-400 font-bold">حدد الموظفين المعنيين بهذه المهمة الرسمية</p>
                </div>
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => setShowEmployeeFilters(!showEmployeeFilters)}
                    className={`px-5 py-3 rounded-xl text-sm font-bold flex items-center gap-2 transition-all border ${
                      showEmployeeFilters || activeEmployeeFiltersCount > 0
                        ? "bg-obat-blue text-white border-obat-blue"
                        : "bg-white text-gray-600 border-obat-border hover:bg-gray-50"
                    }`}
                  >
                    <Filter className="w-4 h-4" />
                    <span>تصفية النتائج</span>
                    {activeEmployeeFiltersCount > 0 && (
                      <span className="w-5 h-5 bg-white text-obat-blue rounded-full flex items-center justify-center text-[10px] font-black mr-1">
                        {activeEmployeeFiltersCount}
                      </span>
                    )}
                  </button>
                  <span className="text-xs font-bold text-obat-blue bg-obat-blue/5 px-4 py-2 rounded-lg">
                    تم اختيار {selectedEmployees.length} موظف
                  </span>
                  <button
                    onClick={() => setSelectedEmployees([])}
                    disabled={selectedEmployees.length === 0}
                    className="text-xs font-bold text-red-500 hover:text-red-600 disabled:opacity-50"
                  >
                    إلغاء الكل
                  </button>
                </div>
              </div>

              {showEmployeeFilters && (
                <div className="bg-white p-6 rounded-2xl border border-obat-border shadow-sm grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-500 pr-1">تصفية حسب القسم</label>
                    <select
                      value={employeeDeptFilter}
                      onChange={(e) => setEmployeeDeptFilter(e.target.value)}
                      className="w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white"
                    >
                      <option value="all">كل الأقسام</option>
                      {employeeDepartments.map(department => (
                        <option key={department} value={department}>{department}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-500 pr-1">تصفية حسب المنصب</label>
                    <select
                      value={employeePositionFilter}
                      onChange={(e) => setEmployeePositionFilter(e.target.value)}
                      className="w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white"
                    >
                      <option value="all">كل المناصب</option>
                      {employeePositions.map(position => (
                        <option key={position} value={position}>{position}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-500 pr-1">حالة الموظف</label>
                    <select
                      value={employeeStatusFilter}
                      onChange={(e) => setEmployeeStatusFilter(e.target.value)}
                      className="w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white"
                    >
                      <option value="all">الكل</option>
                      <option value="available">متاح</option>
                      <option value="on_mission">في مهمة</option>
                      <option value="on_leave">في عطلة</option>
                    </select>
                  </div>
                  {activeEmployeeFiltersCount > 0 && (
                    <div className="md:col-span-3 flex justify-end">
                      <button
                        onClick={() => {
                          setEmployeeDeptFilter("all");
                          setEmployeePositionFilter("all");
                          setEmployeeStatusFilter("all");
                        }}
                        className="text-[10px] font-bold text-red-500 hover:underline uppercase tracking-widest"
                      >
                        إعادة ضبط الفلاتر
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-white rounded-2xl border border-obat-border shadow-sm overflow-hidden">
                <div className="overflow-x-auto no-scrollbar">
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="bg-obat-gray/50 border-b border-obat-border">
                        <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider w-10 text-center">
                          <div 
                            onClick={(e) => {
                              e.stopPropagation();
                              const eligibleIds = filteredEmployeesForMissions
                                .filter(emp => emp.status !== "on_leave")
                                .map(emp => emp.id);
                              
                              if (selectedEmployees.length === eligibleIds.length && eligibleIds.length > 0) {
                                setSelectedEmployees([]);
                              } else {
                                setSelectedEmployees(eligibleIds);
                              }
                            }}
                            className={`w-5 h-5 rounded-md border-2 mx-auto flex items-center justify-center cursor-pointer transition-all ${
                              selectedEmployees.length > 0 
                                ? "bg-obat-blue border-obat-blue text-white" 
                                : "border-gray-200 bg-white hover:border-obat-blue/50"
                            }`}
                          >
                            {selectedEmployees.length > 0 && (
                              selectedEmployees.length === filteredEmployeesForMissions.filter(e => e.status !== "on_leave").length 
                                ? <CheckCircle2 className="w-3.5 h-3.5" />
                                : <div className="w-2 h-0.5 bg-white rounded-full" />
                            )}
                          </div>
                        </th>
                        <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider text-right">
                          <div 
                            className="flex items-center gap-2 cursor-pointer hover:text-obat-blue transition-colors group/th"
                            onClick={() => requestSort('name')}
                          >
                            الموظف
                            <div className="flex flex-col">
                              <ChevronUp className={`w-2.5 h-2.5 -mb-1 ${sortConfig?.key === 'name' && sortConfig.direction === 'asc' ? 'text-obat-blue' : 'text-gray-300'}`} />
                              <ChevronDown className={`w-2.5 h-2.5 ${sortConfig?.key === 'name' && sortConfig.direction === 'desc' ? 'text-obat-blue' : 'text-gray-300'}`} />
                            </div>
                          </div>
                        </th>
                        <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider text-right">
                          <div 
                            className="flex items-center gap-2 cursor-pointer hover:text-obat-blue transition-colors group/th"
                            onClick={() => requestSort('position')}
                          >
                            المنصب
                            <div className="flex flex-col">
                              <ChevronUp className={`w-2.5 h-2.5 -mb-1 ${sortConfig?.key === 'position' && sortConfig.direction === 'asc' ? 'text-obat-blue' : 'text-gray-300'}`} />
                              <ChevronDown className={`w-2.5 h-2.5 ${sortConfig?.key === 'position' && sortConfig.direction === 'desc' ? 'text-obat-blue' : 'text-gray-300'}`} />
                            </div>
                          </div>
                        </th>
                        <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider text-right">
                          <div 
                            className="flex items-center gap-2 cursor-pointer hover:text-obat-blue transition-colors group/th"
                            onClick={() => requestSort('department')}
                          >
                            القسم
                            <div className="flex flex-col">
                              <ChevronUp className={`w-2.5 h-2.5 -mb-1 ${sortConfig?.key === 'department' && sortConfig.direction === 'asc' ? 'text-obat-blue' : 'text-gray-300'}`} />
                              <ChevronDown className={`w-2.5 h-2.5 ${sortConfig?.key === 'department' && sortConfig.direction === 'desc' ? 'text-obat-blue' : 'text-gray-300'}`} />
                            </div>
                          </div>
                        </th>
                        <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider text-right">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-obat-border">
                      {employeesOnPage.map((emp) => (
                        <tr 
                          key={emp.id} 
                          onClick={() => {
                            if (emp.status === "on_leave") return;
                            setSelectedEmployees((prev) =>
                              prev.includes(emp.id)
                                ? prev.filter((id) => id !== emp.id)
                                : [...prev, emp.id],
                            );
                          }}
                          className={`hover:bg-obat-gray/30 transition-colors cursor-pointer group ${
                            selectedEmployees.includes(emp.id) ? "bg-obat-blue/5" : ""
                          } ${emp.status === "on_leave" ? "opacity-50 grayscale cursor-not-allowed" : ""}`}
                        >
                          <td className="px-6 py-4 text-center">
                            <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${
                              selectedEmployees.includes(emp.id) 
                                ? "bg-obat-blue border-obat-blue text-white" 
                                : "border-gray-200 bg-white"
                            }`}>
                              {selectedEmployees.includes(emp.id) && <CheckCircle2 className="w-3.5 h-3.5" />}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              {emp.avatar ? (
                                <img src={emp.avatar} alt={emp.name} className="w-10 h-10 rounded-xl object-cover" />
                              ) : (
                                <div className="w-10 h-10 rounded-xl bg-obat-gray flex items-center justify-center font-bold text-gray-400 text-xs">
                                  {emp.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                                </div>
                              )}
                              <span className="text-sm font-bold text-obat-dark">{emp.name}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-xs font-bold text-gray-500">{emp.position}</td>
                          <td className="px-6 py-4 text-xs font-bold text-gray-500">{emp.department}</td>
                          <td className="px-6 py-4">
                            {emp.status === "on_leave" ? (
                              <span className="px-3 py-1 bg-amber-50 text-amber-600 rounded-full text-[10px] font-black">في عطلة</span>
                            ) : (
                              <span className="px-3 py-1 bg-green-50 text-green-600 rounded-full text-[10px] font-black">نشط</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredEmployeesForMissions.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-6 py-10 text-center text-gray-400 font-bold text-sm">
                            لا يوجد موظفون يطابقون البحث
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-2">
                <p className="text-xs text-gray-500 font-bold">
                  عرض {filteredEmployeesForMissions.length === 0 ? 0 : (employeePage - 1) * employeePageSize + 1}
                  {' - '}
                  {Math.min(employeePage * employeePageSize, filteredEmployeesForMissions.length)}
                  {' من '}
                  {filteredEmployeesForMissions.length} موظف
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setEmployeePage(page => Math.max(1, page - 1))}
                    disabled={employeePage === 1}
                    className="px-4 py-2 rounded-lg text-xs font-bold border border-obat-border bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    السابق
                  </button>
                  <span className="text-xs font-bold text-gray-500">{employeePage} / {employeeTotalPages}</span>
                  <button
                    onClick={() => setEmployeePage(page => Math.min(employeeTotalPages, page + 1))}
                    disabled={employeePage === employeeTotalPages || filteredEmployeesForMissions.length === 0}
                    className="px-4 py-2 rounded-lg text-xs font-bold border border-obat-border bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    التالي
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-10">
              {/* Selected Employees Summary */}
              <div className="xl:col-span-3 space-y-6">
                <div className="bg-white p-6 rounded-2xl border border-obat-border shadow-sm space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-sm font-bold text-obat-dark">الموظفون المختارون</h3>
                    <button 
                      onClick={() => setCreateStep(1)}
                      className="text-[10px] font-bold text-obat-blue hover:underline"
                    >
                      تعديل
                    </button>
                  </div>
                  <div className="space-y-2 max-h-[500px] overflow-y-auto no-scrollbar pr-1">
                    {selectedEmployees.map(id => {
                      const emp = employees.find(e => e.id === id);
                      if (!emp) return null;
                      return (
                        <div key={id} className="flex items-center gap-3 p-2 bg-obat-gray rounded-xl">
                          <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-[10px] font-bold text-obat-blue">
                            {emp.name.split(" ")[0][0]}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-obat-dark truncate">{emp.name}</p>
                            <p className="text-[9px] text-gray-400 truncate">{emp.position}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Form */}
              <div className="xl:col-span-9 space-y-8 bg-white p-8 rounded-2xl border border-obat-border shadow-sm h-fit">
                <div className="space-y-6">
                  <h3 className="text-lg font-bold text-obat-dark tracking-tight">الخطوة 2: تفاصيل المهمة الرسمية</h3>

               <div className="flex gap-2 bg-obat-gray p-1 rounded-xl">
                <button
                  onClick={() => {
                    const now = new Date();
                    setMissionData((p) => ({ 
                      ...p, 
                      type: "monthly",
                      isIndefinite: false,
                      ...getMonthRange(now)
                    }));
                  }}
                  className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    missionData.type === "monthly" ? "bg-white text-obat-blue shadow-sm" : "text-gray-400 hover:text-gray-600"
                  }`}
                >
                  مهمة شهرية
                </button>
                <button
                  onClick={() => setMissionData((p) => ({ ...p, type: "special" }))}
                  className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    missionData.type === "special" ? "bg-white text-obat-blue shadow-sm" : "text-gray-400 hover:text-gray-600"
                  }`}
                >
                  مهمة خاصة
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-500 pr-1">طبيعة المهمة والغرض منها</label>
                <div className="space-y-2">
                  <select
                    value={isCustomNature ? "other" : missionData.nature}
                    onChange={(e) => {
                      if (e.target.value === "other") {
                        setIsCustomNature(true);
                        setMissionData((p) => ({ ...p, nature: "" }));
                      } else {
                        setIsCustomNature(false);
                        setMissionData((p) => ({ ...p, nature: e.target.value }));
                      }
                    }}
                    className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all font-bold"
                  >
                    <option value="">-- اختر طبيعة المهمة --</option>
                    <option value="توصيل وثائق إدارية">توصيل وثائق إدارية</option>
                    <option value="حضور اجتماع عمل">حضور اجتماع عمل</option>
                    <option value="معاينة ميدانية">معاينة ميدانية</option>
                    <option value="استلام معدات">استلام معدات</option>
                    <option value="تكوين / تدريب">تكوين / تدريب</option>
                    <option value="other">طبيعة أخرى...</option>
                  </select>
                  
                  {isCustomNature && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      <textarea
                        rows={3}
                        value={missionData.nature}
                        onChange={(e) => setMissionData((prev) => ({ ...prev, nature: e.target.value }))}
                        className="w-full bg-obat-gray border border-transparent rounded-xl p-4 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all resize-none"
                        placeholder="أدخل تفاصيل المهمة هنا..."
                      />
                    </motion.div>
                  )}
                </div>
              </div>

               <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-500 pr-1">
                    {missionData.type === "monthly" ? "الشهر" : "تاريخ البدء"}
                  </label>
                  <input
                    type={missionData.type === "monthly" ? "month" : "date"}
                    value={missionData.type === "monthly" ? missionData.startDate?.slice(0, 7) || "" : missionData.startDate}
                    onChange={(e) => {
                      const selectedDate = e.target.value;
                      if (!selectedDate) return;
                      if (missionData.type === 'monthly') {
                        setMissionData(p => ({ ...p, ...getMonthRange(parseISO(`${selectedDate}-01`)) }));
                      } else {
                        setMissionData(p => ({ ...p, startDate: selectedDate }));
                      }
                    }}
                    className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center pr-1">
                    <label className="text-xs font-bold text-gray-500">تاريخ الانتهاء</label>
                    {missionData.type !== 'monthly' && (
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={missionData.isIndefinite}
                          onChange={(e) => setMissionData((p) => ({ ...p, isIndefinite: e.target.checked }))}
                          className="w-3.5 h-3.5 rounded-md border-gray-300 text-obat-blue focus:ring-obat-blue"
                        />
                        <span className="text-[10px] text-gray-500 font-bold">غير محدد</span>
                      </label>
                    )}
                  </div>
                  <input
                    type="date"
                    disabled={missionData.isIndefinite || missionData.type === 'monthly'}
                    value={missionData.endDate}
                    onChange={(e) => setMissionData((p) => ({ ...p, endDate: e.target.value }))}
                    className={`w-full border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all ${
                      missionData.isIndefinite || missionData.type === 'monthly' ? "bg-gray-100 text-gray-300 opacity-50" : "bg-obat-gray"
                    }`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-500 pr-1">الوجهات (فاصل بـ ،)</label>
                <input
                  type="text"
                  placeholder="مثال: الجزائر العاصمة، وهران، قسنطينة"
                  className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all"
                  onBlur={(e) =>
                    setMissionData((prev) => ({
                      ...prev,
                      locations: e.target.value.split("،").map((l) => l.trim()).filter(Boolean),
                    }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-500 pr-1">وسيلة النقل</label>
                <div className="space-y-2">
                  <select
                    value={isCustomTransport ? "other" : missionData.transportMode}
                    onChange={(e) => {
                      if (e.target.value === "other") {
                        setIsCustomTransport(true);
                        setMissionData((p) => ({ ...p, transportMode: "" }));
                      } else {
                        setIsCustomTransport(false);
                        setMissionData((p) => ({ ...p, transportMode: e.target.value }));
                      }
                    }}
                    className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all"
                  >
                    <option value="service_car">سيارة</option>
                    <option value="train">قطار</option>
                    <option value="plane">طائرة</option>
                    <option value="other">وسيلة أخرى...</option>
                  </select>
                  
                  {isCustomTransport && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      <input
                        type="text"
                        placeholder="أدخل وسيلة النقل..."
                        value={missionData.transportMode}
                        onChange={(e) => setMissionData((p) => ({ ...p, transportMode: e.target.value }))}
                        className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all"
                      />
                    </motion.div>
                  )}
                </div>
              </div>
            </div>
            </div>
          </div>
        )}
      </div>
    ) : (
        /* History View */
        <div className="space-y-6">
           <div className="flex flex-wrap items-end gap-6 bg-white p-6 rounded-2xl border border-obat-border shadow-sm">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-500 flex items-center gap-2"><Filter className="w-3 h-3" /> حالة المهمة</label>
              <select value={historyStatusFilter} onChange={(e) => setHistoryStatusFilter(e.target.value)} className="min-w-[180px] bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white transition-all">
                <option value="all">كل الحالات</option>
                <option value="planned">مخطط لها</option>
                <option value="active">قيد التنفيذ</option>
                <option value="completed">منتهية</option>
                <option value="cancelled">ملغاة</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-500 flex items-center gap-2"><Filter className="w-3 h-3" /> نوع المهمة</label>
              <select value={historyTypeFilter} onChange={(e) => setHistoryTypeFilter(e.target.value)} className="min-w-[180px] bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white transition-all">
                <option value="all">كل الأنواع</option>
                <option value="monthly">شهرية</option>
                <option value="special">خاصة</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredMissions.map(mission => (
              <div key={mission.id} className="bg-white rounded-2xl border border-obat-border p-5 flex flex-col gap-4 hover:shadow-lg transition-all">
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-obat-blue/5 text-obat-blue flex items-center justify-center font-bold border border-obat-blue/10">
                      {mission.employeeName.charAt(0)}
                    </div>
                    <div>
                      <p className="font-bold text-obat-dark text-sm">{mission.employeeName}</p>
                      <p className="text-[10px] text-gray-400 font-mono">{mission.reference}</p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => handlePrint(mission)} className="p-2 hover:bg-obat-gray rounded-lg text-gray-400 hover:text-obat-blue transition-all"><Printer className="w-4 h-4" /></button>
                    <button onClick={() => handleDeleteMission(mission.id)} className="p-2 hover:bg-red-50 rounded-lg text-gray-300 hover:text-red-500 transition-all"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
                <div className="pt-4 border-t border-obat-border/50 flex items-center justify-between">
                   <div className="flex items-center gap-2">
                      {getStatusIcon(mission.status)}
                      <select 
                        value={mission.status}
                        onChange={(e) => handleStatusChange(mission.id, e.target.value)}
                        className="text-[10px] font-bold text-gray-500 bg-transparent border-none outline-none cursor-pointer hover:text-obat-blue transition-colors"
                      >
                        <option value="planned">مخطط لها</option>
                        <option value="active">قيد التنفيذ</option>
                        <option value="completed">منتهية</option>
                        <option value="cancelled">ملغاة</option>
                      </select>
                   </div>
                   <span className="text-[10px] text-gray-400">{format(parseISO(mission.startDate), 'yyyy/MM/dd')}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
