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
  Search,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { motion } from 'motion/react';
import { format, endOfMonth, parseISO, startOfMonth } from 'date-fns';
import { ar } from 'date-fns/locale';
import { useApp } from '../context/AppContext';
import { Mission } from '../types';
import { MissionA4 } from '../components/missions/MissionA4';

const getMonthRange = (date: Date) => ({
  startDate: format(startOfMonth(date), "yyyy-MM-dd"),
  endDate: format(endOfMonth(date), "yyyy-MM-dd"),
});

const builtInMissionNatures = [
  "توصيل وثائق إدارية",
  "حضور اجتماع عمل",
  "معاينة ميدانية",
  "استلام معدات",
  "تكوين / تدريب",
];
const builtInTransportModes = ["service_car", "train", "plane"];

const saveMissionOption = async (endpoint: string, name: string) => {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (response.status === 409) return;
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(typeof error?.error === "string" ? error.error : "Failed to save mission option");
  }
};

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

const getMissionPeriodLabel = (mission: Mission) => {
  if (mission.type === "monthly") {
    return format(parseISO(mission.startDate), "MMMM yyyy", { locale: ar });
  }

  const startDate = format(parseISO(mission.startDate), "dd/MM/yyyy");
  const endDate = mission.isIndefinite
    ? "غير محدد"
    : format(parseISO(mission.endDate), "dd/MM/yyyy");
  return `${startDate} - ${endDate}`;
};

export const MissionsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const typeParam = searchParams.get('type');
  const missionSubTab = searchParams.get('view') === 'history' ? 'history' : 'create';
  const setMissionSubTab = (tab: "create" | "history") => {
    const nextSearchParams = new URLSearchParams(searchParams);
    if (tab === "history") {
      nextSearchParams.set("view", "history");
    } else {
      nextSearchParams.delete("view");
    }
    setSearchParams(nextSearchParams);
  };

  const { 
    user, 
    employees, 
    missions, 
    refreshData, 
    searchTerm,
    setSearchTerm,
    setLoading
  } = useApp();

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
  const [locationsInput, setLocationsInput] = useState("");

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
  const [historyDepartmentFilter, setHistoryDepartmentFilter] = useState<string>("all");
  const [historyDateFrom, setHistoryDateFrom] = useState("");
  const [historyDateTo, setHistoryDateTo] = useState("");
  const [expandedDepartment, setExpandedDepartment] = useState<string | null>(null);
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
    setHistoryTypeFilter(typeParam || "all");
  }, [typeParam]);

  const [printingMissions, setPrintingMissions] = useState<Mission[] | null>(null);
  const [isCustomTransport, setIsCustomTransport] = useState(false);
  const [customTransportOptions, setCustomTransportOptions] = useState<string[]>([]);
  const [isCustomNature, setIsCustomNature] = useState(false);
  const [customNatureOptions, setCustomNatureOptions] = useState<string[]>([]);

  useEffect(() => {
    fetch('/api/missions/transports')
      .then((response) => {
        if (!response.ok) throw new Error('Failed to load mission transports');
        return response.json();
      })
      .then((transports: unknown) => {
        if (Array.isArray(transports)) {
          setCustomTransportOptions(transports.filter((transport): transport is string => typeof transport === 'string'));
        }
      })
      .catch((error) => console.error(error));

    fetch('/api/missions/natures')
      .then((response) => {
        if (!response.ok) throw new Error('Failed to load mission natures');
        return response.json();
      })
      .then((natures: unknown) => {
        if (Array.isArray(natures)) {
          setCustomNatureOptions(natures.filter((nature): nature is string => typeof nature === 'string'));
        }
      })
      .catch((error) => console.error(error));
  }, []);

  useEffect(() => {
    if (!printingMissions?.length) return;
    window.print();
    setPrintingMissions(null);
  }, [printingMissions]);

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
    const normalizedSearch = String(searchTerm || '').toLowerCase();
    return missionEligibleEmployees.filter(
      (emp) =>
        (String(emp.name || '').toLowerCase().includes(normalizedSearch) ||
          String(emp.registrationNumber || '').toLowerCase().includes(normalizedSearch) ||
          String(emp.department || '').toLowerCase().includes(normalizedSearch)) &&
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
        const normalizedSearch = String(searchTerm || '').toLowerCase();
        const matchesSearch =
          String(m.employeeName || '').toLowerCase().includes(normalizedSearch) ||
          String(m.reference || '').toLowerCase().includes(normalizedSearch) ||
          String(m.nature || '').toLowerCase().includes(normalizedSearch);

        const matchesStatus =
          historyStatusFilter === "all" || m.status === historyStatusFilter;

        const matchesType = 
          historyTypeFilter === "all" || m.type === historyTypeFilter;

        const missionEndDate = m.isIndefinite || !m.endDate ? "9999-12-31" : m.endDate;
        const validDateRange = !historyDateFrom || !historyDateTo || historyDateFrom <= historyDateTo;
        const matchesDateRange =
          validDateRange &&
          (!historyDateFrom || missionEndDate >= historyDateFrom) &&
          (!historyDateTo || m.startDate <= historyDateTo);

        const department = m.employeeDepartment?.trim() || "غير محدد";
        const matchesDepartment =
          historyDepartmentFilter === "all" || department === historyDepartmentFilter;

        return matchesSearch && matchesStatus && matchesType && matchesDepartment && matchesDateRange;
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
  }, [missions, searchTerm, historyStatusFilter, historyTypeFilter, historyDepartmentFilter, historyDateFrom, historyDateTo]);

  const historyDepartments = useMemo(() => {
    const departments = missions.map(mission => mission.employeeDepartment?.trim() || "غير محدد");
    return [...new Set(departments)].sort((a, b) => a.localeCompare(b, "ar"));
  }, [missions]);

  const missionsByDepartment = useMemo(() => {
    const groupedMissions = new Map<string, Mission[]>();
    filteredMissions.forEach(mission => {
      const department = mission.employeeDepartment?.trim() || "غير محدد";
      const departmentMissions = groupedMissions.get(department) || [];
      departmentMissions.push(mission);
      groupedMissions.set(department, departmentMissions);
    });
    return [...groupedMissions.entries()].sort(([departmentA], [departmentB]) =>
      departmentA.localeCompare(departmentB, "ar")
    );
  }, [filteredMissions]);

  const handleCreateMission = async (printAfterCreate = false) => {
    if (selectedEmployees.length === 0) {
      await Swal.fire('تنبيه', 'الرجاء اختيار موظف واحد على الأقل', 'warning');
      return;
    }
    if (!missionData.nature?.trim()) {
      await Swal.fire('تنبيه', 'الرجاء إدخال طبيعة المهمة', 'warning');
      return;
    }
    if (!missionData.startDate) {
      await Swal.fire('تنبيه', 'الرجاء تحديد تاريخ البدء', 'warning');
      return;
    }
    if (!missionData.locations?.some((location) => location.trim())) {
      await Swal.fire('تنبيه', 'الرجاء إدخال الوجهات', 'warning');
      return;
    }
    if (!missionData.transportMode?.trim()) {
      await Swal.fire('تنبيه', 'الرجاء تحديد وسيلة النقل', 'warning');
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
      const nature = missionData.nature?.trim() || "";
      const transportMode = missionData.transportMode?.trim() || "";
      const isBuiltInNature = builtInMissionNatures.some((value) => value.toLowerCase() === nature.toLowerCase());
      const isBuiltInTransport = builtInTransportModes.some((value) => value.toLowerCase() === transportMode.toLowerCase());

      if (!isBuiltInNature) {
        await saveMissionOption("/api/missions/natures", nature);
        setCustomNatureOptions((previous) => previous.includes(nature) ? previous : [...previous, nature]);
      }
      if (!isBuiltInTransport) {
        await saveMissionOption("/api/missions/transports", transportMode);
        setCustomTransportOptions((previous) => previous.includes(transportMode) ? previous : [...previous, transportMode]);
      }
      setIsCustomNature(false);
      setIsCustomTransport(false);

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
      const createdMissions: Mission[] = [];

      for (const empId of selectedEmployees) {
        const emp = employees.find((e) => e.id === empId);
        if (!emp) continue;

        currentSequence++;
        const id = Math.random().toString(36).substr(2, 9);
        const missionRef = `${currentSequence.toString().padStart(5, '0')}/${currentYear}`;
        const createdAt = new Date().toISOString();
        const newMission = {
          ...missionData,
          nature,
          transportMode,
          ...missionDates,
          isIndefinite: missionData.type === "monthly" ? false : missionData.isIndefinite,
          id,
          employeeId: empId,
          employeeName: emp.name,
          employeePosition: emp.position,
          employeeDepartment: emp.department,
          reference: missionRef,
          createdAt,
          status: "planned" as const,
        } as Mission;

        const response = await fetch("/api/missions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...newMission, userId: user.id }),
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
          const error = await response.json().catch(() => null);
          throw new Error(typeof error?.error === 'string' ? error.error : 'Failed to create mission');
        }
        const savedMission = await response.json() as { id?: string };
        if (typeof savedMission.id !== 'string' || !savedMission.id) {
          throw new Error('The server did not return the saved mission ID');
        }
        createdMissions.push({ ...newMission, id: savedMission.id });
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
      if (printAfterCreate && createdMissions.length > 0) {
        setPrintingMissions(createdMissions);
      }
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : 'حدث خطأ أثناء حفظ المهمة';
      await Swal.fire('خطأ!', message === 'Failed to create mission' ? 'حدث خطأ أثناء حفظ المهمة' : message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = (missionsToPrint: Mission | Mission[]) => {
    setPrintingMissions(Array.isArray(missionsToPrint) ? missionsToPrint : [missionsToPrint]);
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
        const response = await fetch(`/api/missions/${id}`, { method: "DELETE" });
        if (!response.ok) {
          const error = await response.json().catch(() => null);
          throw new Error(error?.error || "تعذر حذف المهمة");
        }
        refreshData();
        await Swal.fire({
          title: 'تم الحذف!',
          text: 'تم حذف المهمة بنجاح.',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false
        });
      } catch (err) {
        console.error(err);
        const message = err instanceof Error ? err.message : 'حدث خطأ أثناء الحذف';
        await Swal.fire('خطأ!', message, 'error');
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
      {printingMissions && (
        <MissionA4 missions={printingMissions} />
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
              المهمات المسجلة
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
                onClick={() => handleCreateMission()}
                disabled={selectedEmployees.length === 0}
                className="px-8 py-3 bg-obat-blue text-white rounded-xl text-sm font-bold shadow-lg shadow-obat-blue/20 hover:bg-blue-700 transition-all disabled:opacity-50 disabled:grayscale flex items-center justify-center gap-2"
              >
                حفظ وإصدار ({selectedEmployees.length})
              </button>
              {missionData.type === "monthly" && (
                <button
                  onClick={() => handleCreateMission(true)}
                  disabled={selectedEmployees.length === 0}
                  className="px-6 py-3 bg-obat-teal text-white rounded-xl text-sm font-bold hover:brightness-95 transition-all disabled:opacity-50 disabled:grayscale flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4" />
                  إصدار وطباعة ({selectedEmployees.length})
                </button>
              )}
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
                <div className="flex items-center gap-3">
                  <div className="relative w-64">
                    <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                      placeholder="الاسم أو رقم التسجيل"
                      className="h-11 w-full rounded-xl border border-obat-border bg-obat-gray py-2.5 pl-3 pr-10 text-xs font-bold outline-none transition-all focus:border-obat-blue focus:bg-white focus:ring-1 focus:ring-obat-blue"
                    />
                  </div>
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
                        <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider text-right">رقم التسجيل</th>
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
                          <td className="px-6 py-4 text-xs font-mono font-bold text-gray-500">{emp.registrationNumber}</td>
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
                          <td colSpan={6} className="px-6 py-10 text-center text-gray-400 font-bold text-sm">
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
                    {customNatureOptions.map((nature) => (
                      <option key={nature} value={nature}>{nature}</option>
                    ))}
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
                      <button
                        type="button"
                        onClick={async () => {
                          const customNature = missionData.nature?.trim();
                          if (!customNature) return;
                          try {
                            const response = await fetch('/api/missions/natures', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ name: customNature }),
                            });
                            if (response.status === 409) {
                              setMissionData((prev) => ({ ...prev, nature: customNature }));
                              setIsCustomNature(false);
                              return;
                            }
                            if (!response.ok) throw new Error('Failed to save mission nature');
                            const natures = await response.json() as string[];
                            setCustomNatureOptions(natures);
                            setMissionData((prev) => ({ ...prev, nature: customNature }));
                            setIsCustomNature(false);
                          } catch (error) {
                            console.error(error);
                            await Swal.fire('خطأ!', 'تعذر حفظ طبيعة المهمة في قاعدة البيانات', 'error');
                          }
                        }}
                        disabled={!missionData.nature?.trim()}
                        className="mt-2 rounded-lg border border-obat-border bg-white px-4 py-2 text-xs font-bold text-obat-blue transition-all hover:bg-obat-blue/5 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        إضافة الطبيعة إلى القائمة
                      </button>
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
                  value={locationsInput}
                  className="w-full bg-obat-gray border border-transparent rounded-xl p-3 text-sm focus:ring-1 focus:ring-obat-blue focus:bg-white outline-none transition-all"
                  onChange={(e) => {
                    setLocationsInput(e.target.value);
                    setMissionData((prev) => ({
                      ...prev,
                      locations: e.target.value.split("،").map((l) => l.trim()).filter(Boolean),
                    }));
                  }}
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
                    {customTransportOptions.map((transport) => (
                      <option key={transport} value={transport}>{transport}</option>
                    ))}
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
                      <button
                        type="button"
                        onClick={async () => {
                          const customTransport = missionData.transportMode?.trim();
                          if (!customTransport) return;
                          try {
                            const response = await fetch('/api/missions/transports', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ name: customTransport }),
                            });
                            if (response.status === 409) {
                              setMissionData((prev) => ({ ...prev, transportMode: customTransport }));
                              setIsCustomTransport(false);
                              return;
                            }
                            if (!response.ok) throw new Error('Failed to save mission transport');
                            const transports = await response.json() as string[];
                            setCustomTransportOptions(transports);
                            setMissionData((prev) => ({ ...prev, transportMode: customTransport }));
                            setIsCustomTransport(false);
                          } catch (error) {
                            console.error(error);
                            await Swal.fire('خطأ!', 'تعذر حفظ وسيلة النقل في قاعدة البيانات', 'error');
                          }
                        }}
                        disabled={!missionData.transportMode?.trim()}
                        className="mt-2 rounded-lg border border-obat-border bg-white px-4 py-2 text-xs font-bold text-obat-blue transition-all hover:bg-obat-blue/5 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        إضافة وسيلة النقل إلى القائمة
                      </button>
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
           <div className="flex flex-wrap items-end gap-4 bg-white p-6 rounded-2xl border border-obat-border shadow-sm">
            <div className="flex w-full flex-col gap-1.5 sm:w-[180px]">
              <label className="text-xs font-bold text-gray-500 flex items-center gap-2"><Filter className="w-3 h-3" /> حالة المهمة</label>
              <select value={historyStatusFilter} onChange={(e) => setHistoryStatusFilter(e.target.value)} className="h-11 w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white transition-all">
                <option value="all">كل الحالات</option>
                <option value="planned">مخطط لها</option>
                <option value="active">قيد التنفيذ</option>
                <option value="completed">منتهية</option>
                <option value="cancelled">ملغاة</option>
              </select>
            </div>

            <div className="flex w-full flex-col gap-1.5 sm:w-[180px]">
              <label className="text-xs font-bold text-gray-500 flex items-center gap-2"><Filter className="w-3 h-3" /> نوع المهمة</label>
              <select value={historyTypeFilter} onChange={(e) => setHistoryTypeFilter(e.target.value)} className="h-11 w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white transition-all">
                <option value="all">كل الأنواع</option>
                <option value="monthly">شهرية</option>
                <option value="special">خاصة</option>
              </select>
            </div>

            <div className="flex w-full flex-col gap-1.5 sm:w-[220px]">
              <label className="text-xs font-bold text-gray-500 flex items-center gap-2"><Filter className="w-3 h-3" /> المركز / المؤسسة</label>
              <select value={historyDepartmentFilter} onChange={(e) => setHistoryDepartmentFilter(e.target.value)} className="h-11 w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white transition-all">
                <option value="all">كل المراكز</option>
                {historyDepartments.map(department => (
                  <option key={department} value={department}>{department}</option>
                ))}
              </select>
            </div>

            <div className="flex w-full flex-col gap-1.5 sm:w-[180px]">
              <label className="text-xs font-bold text-gray-500">من تاريخ</label>
              <input
                type="date"
                lang="fr-FR"
                dir="ltr"
                value={historyDateFrom}
                max={historyDateTo || undefined}
                onChange={(e) => setHistoryDateFrom(e.target.value)}
                className="h-11 w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white transition-all"
              />
            </div>

            <div className="flex w-full flex-col gap-1.5 sm:w-[180px]">
              <label className="text-xs font-bold text-gray-500">إلى تاريخ</label>
              <input
                type="date"
                lang="fr-FR"
                dir="ltr"
                value={historyDateTo}
                min={historyDateFrom || undefined}
                onChange={(e) => setHistoryDateTo(e.target.value)}
                className="h-11 w-full bg-obat-gray border border-transparent rounded-xl p-2.5 text-xs font-bold outline-none focus:ring-1 focus:ring-obat-blue focus:bg-white transition-all"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-obat-border bg-white">
            <table className="w-full min-w-[1120px] border-collapse text-right">
              <thead>
                <tr className="border-b border-obat-border bg-obat-gray/50">
                  <th className="px-5 py-4 text-xs font-black text-gray-500">المركز / المؤسسة</th>
                  <th className="px-5 py-4 text-xs font-black text-gray-500">عدد أوامر المهمة</th>
                  <th className="px-5 py-4 text-xs font-black text-gray-500">النوع</th>
                  <th className="px-5 py-4 text-xs font-black text-gray-500">الفترة</th>
                  <th className="px-5 py-4 text-xs font-black text-gray-500">الحالة</th>
                  <th className="px-5 py-4 text-xs font-black text-gray-500">الإجراءات</th>
                </tr>
              </thead>
              {missionsByDepartment.map(([department, departmentMissions]) => {
                const isExpanded = expandedDepartment === department;
                const missionPeriods = [...new Set(departmentMissions.map(getMissionPeriodLabel))];
                return (
                  <tbody key={department} className="divide-y divide-obat-border">
                    <tr
                      onClick={() => setExpandedDepartment(isExpanded ? null : department)}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setExpandedDepartment(isExpanded ? null : department);
                        }
                      }}
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      className="cursor-pointer hover:bg-obat-gray/20 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-obat-blue/40"
                    >
                      <td className="px-5 py-4 text-sm font-bold text-obat-dark">{department}</td>
                      <td className="px-5 py-4 text-sm font-semibold text-gray-600">{departmentMissions.length}</td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { type: "monthly", label: "شهرية", className: "bg-blue-50 text-blue-700" },
                            { type: "special", label: "خاصة", className: "bg-violet-50 text-violet-700" },
                          ].map(({ type, label, className }) => {
                            const count = departmentMissions.filter(mission => mission.type === type).length;
                            return count > 0 ? (
                              <span key={type} className={`whitespace-nowrap rounded px-2 py-1 text-[10px] font-bold ${className}`}>
                                {label}: {count}
                              </span>
                            ) : null;
                          })}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-600">{missionPeriods.join("، ")}</td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { status: "planned", label: "مخطط لها", className: "bg-amber-50 text-amber-700" },
                            { status: "active", label: "قيد التنفيذ", className: "bg-sky-50 text-sky-700" },
                            { status: "completed", label: "منتهية", className: "bg-emerald-50 text-emerald-700" },
                            { status: "cancelled", label: "ملغاة", className: "bg-red-50 text-red-700" },
                          ].map(({ status, label, className }) => {
                            const count = departmentMissions.filter(mission => mission.status === status).length;
                            return count > 0 ? (
                              <span key={status} className={`whitespace-nowrap rounded px-2 py-1 text-[10px] font-bold ${className}`}>
                                {label}: {count}
                              </span>
                            ) : null;
                          })}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              handlePrint(departmentMissions);
                            }}
                            title="طباعة جميع أوامر هذا المركز"
                            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-obat-blue hover:bg-obat-blue/5"
                          >
                            <Printer className="h-4 w-4" />
                            طباعة الأوامر
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr>
                        <td colSpan={6} className="bg-gray-50/70 p-4">
                          <div className="overflow-x-auto rounded-lg border border-obat-border bg-white">
                            <table className="w-full min-w-[1050px] border-collapse text-right">
                              <thead>
                                <tr className="border-b border-obat-border bg-obat-gray/40">
                                  <th className="px-4 py-3 text-[11px] font-black text-gray-500">رقم الأمر</th>
                                  <th className="px-4 py-3 text-[11px] font-black text-gray-500">الاسم واللقب</th>
                                  <th className="px-4 py-3 text-[11px] font-black text-gray-500">الوظيفة</th>
                                  <th className="px-4 py-3 text-[11px] font-black text-gray-500">النوع</th>
                                  <th className="px-4 py-3 text-[11px] font-black text-gray-500">طبيعة المهمة</th>
                                  <th className="px-4 py-3 text-[11px] font-black text-gray-500">الفترة</th>
                                  <th className="px-4 py-3 text-[11px] font-black text-gray-500">الحالة</th>
                                  <th className="px-4 py-3 text-[11px] font-black text-gray-500">إجراءات</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-obat-border">
                                {departmentMissions.map(mission => (
                                  <tr key={mission.id}>
                                    <td className="px-4 py-3 text-xs font-mono text-gray-600">{mission.reference}</td>
                                    <td className="px-4 py-3 text-xs font-bold text-obat-dark">{String(mission.employeeName || "—")}</td>
                                    <td className="px-4 py-3 text-xs text-gray-600">{String(mission.employeePosition || "—")}</td>
                                    <td className="px-4 py-3 text-xs text-gray-600">{mission.type === "monthly" ? "شهرية" : "خاصة"}</td>
                                    <td className="px-4 py-3 text-xs text-gray-600">{mission.nature}</td>
                                    <td className="px-4 py-3 text-xs text-gray-600">{getMissionPeriodLabel(mission)}</td>
                                    <td className="px-4 py-3">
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
                                    </td>
                                    <td className="px-4 py-3">
                                      <div className="flex items-center gap-1">
                                        <button onClick={() => handlePrint(mission)} title="طباعة أمر المهمة" className="rounded-lg p-2 text-gray-400 hover:bg-obat-gray hover:text-obat-blue">
                                          <Printer className="h-4 w-4" />
                                        </button>
                                        <button onClick={() => handleDeleteMission(mission.id)} title="حذف أمر المهمة" className="rounded-lg p-2 text-gray-300 hover:bg-red-50 hover:text-red-500">
                                          <Trash2 className="h-4 w-4" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                );
              })}
              {missionsByDepartment.length === 0 && (
                <tbody>
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm font-bold text-gray-400">لا توجد مهمات مطابقة للفلاتر المحددة</td>
                  </tr>
                </tbody>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
