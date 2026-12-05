import { FormEvent, useEffect, useState } from 'react';
import { Building2, Check, Pencil, Shield, Trash2, UserPlus, X } from 'lucide-react';
import Swal from 'sweetalert2';
import { useApp } from '../context/AppContext';

interface ManagedUser {
  id: string;
  email: string;
  sectors: string[];
  role: 'admin' | 'user';
  createdAt: string;
}

interface ManagedSector {
  id: number;
  name: string;
}

export const UsersPage = () => {
  const { setUser } = useApp();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [centers, setCenters] = useState<ManagedSector[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [newSector, setNewSector] = useState('');
  const [selectedSectors, setSelectedSectors] = useState<string[]>([]);
  const [editingSectorId, setEditingSectorId] = useState<number | null>(null);
  const [editingSectorName, setEditingSectorName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isCreatingSector, setIsCreatingSector] = useState(false);
  const [isSavingSector, setIsSavingSector] = useState(false);
  const availableSectors = centers.map(center => center.name);

  const loadUsers = async () => {
    const response = await fetch('/api/admin/users');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Failed to load users');
    setUsers(data);
  };

  const loadSectors = async () => {
    const response = await fetch('/api/admin/sectors');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Failed to load centers');
    setCenters(data);
  };

  useEffect(() => {
    Promise.all([loadUsers(), loadSectors()]).catch((error) => {
      console.error(error);
      void Swal.fire('خطأ!', 'تعذر تحميل بيانات الإدارة', 'error');
    });
  }, []);

  const toggleSector = (sector: string) => {
    setSelectedSectors(current =>
      current.includes(sector)
        ? current.filter(item => item !== sector)
        : [...current, sector],
    );
  };

  const handleCreateSector = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsCreatingSector(true);
    try {
      const response = await fetch('/api/admin/sectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newSector }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Center creation failed');

      setCenters(data.centers);
      setUser((current: any) => current ? { ...current, sectors: data.sectors } : current);
      setNewSector('');
      await Swal.fire({
        title: 'تم إنشاء المركز',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : 'حدث خطأ أثناء إنشاء المركز';
      await Swal.fire('تعذر إنشاء المركز', message, 'error');
    } finally {
      setIsCreatingSector(false);
    }
  };

  const handleUpdateSector = async (event: FormEvent<HTMLFormElement>, center: ManagedSector) => {
    event.preventDefault();
    setIsSavingSector(true);
    try {
      const response = await fetch(`/api/admin/sectors/${center.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editingSectorName }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Center update failed');

      setCenters(data.centers);
      setUser((current: any) => current ? { ...current, sectors: data.sectors } : current);
      setSelectedSectors(current => current.map(sector => sector === center.name ? data.name : sector));
      setEditingSectorId(null);
      setEditingSectorName('');
      await loadUsers();
      await Swal.fire({
        title: 'تم تعديل المركز',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : 'حدث خطأ أثناء تعديل المركز';
      await Swal.fire('تعذر تعديل المركز', message, 'error');
    } finally {
      setIsSavingSector(false);
    }
  };

  const handleDeleteSector = async (center: ManagedSector) => {
    const confirmation = await Swal.fire({
      title: 'حذف المركز',
      text: `هل أنت متأكد من حذف المركز «${center.name}»؟`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'نعم، حذف',
      cancelButtonText: 'إلغاء',
      reverseButtons: true,
    });
    if (!confirmation.isConfirmed) return;

    try {
      const response = await fetch(`/api/admin/sectors/${center.id}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Center deletion failed');

      setCenters(data.centers);
      setUser((current: any) => current ? { ...current, sectors: data.sectors } : current);
      setSelectedSectors(current => current.filter(sector => sector !== center.name));
      await loadUsers();
      await Swal.fire({
        title: 'تم حذف المركز',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : 'حدث خطأ أثناء حذف المركز';
      await Swal.fire('تعذر حذف المركز', message, 'error');
    }
  };

  const handleCreateUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selectedSectors.length === 0) {
      await Swal.fire('تنبيه', 'اختر مركزاً واحداً على الأقل لهذا المستخدم', 'warning');
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: username, password, sectors: selectedSectors }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'User creation failed');

      setUsername('');
      setPassword('');
      setSelectedSectors([]);
      await loadUsers();
      await Swal.fire({
        title: 'تم إنشاء المستخدم',
        text: 'يمكن للمستخدم تسجيل الدخول بالبيانات التي حددتها.',
        icon: 'success',
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : 'حدث خطأ أثناء إنشاء المستخدم';
      await Swal.fire('تعذر إنشاء المستخدم', message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8" dir="rtl">
      <header className="mb-8 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-obat-blue/5 text-obat-blue">
          <Shield className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-obat-dark">إدارة المستخدمين</h1>
          <p className="mt-1 text-xs text-gray-500">إنشاء حسابات وتحديد المراكز المسموح بها</p>
        </div>
      </header>

      <section className="mb-8 rounded-xl border border-obat-border bg-white p-5 md:p-6">
        <div className="mb-5 flex items-center gap-2">
          <Building2 className="h-4 w-4 text-obat-blue" />
          <h2 className="text-sm font-bold text-obat-dark">إنشاء مركز / مؤسسة</h2>
        </div>
        <form onSubmit={handleCreateSector} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            required
            maxLength={128}
            value={newSector}
            onChange={(event) => setNewSector(event.target.value)}
            placeholder="اسم المركز / المؤسسة"
            className="h-11 w-full rounded-lg border border-obat-border bg-white px-3 text-sm outline-none focus:border-obat-blue focus:ring-1 focus:ring-obat-blue sm:max-w-md"
          />
          <button
            type="submit"
            disabled={isCreatingSector}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-obat-blue px-5 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Building2 className="h-4 w-4" />
            إنشاء المركز
          </button>
        </form>
        <div className="mt-4 border-t border-obat-border pt-2">
          {centers.map(center => (
            <div key={center.id} className="flex min-h-11 items-center justify-between gap-3 border-b border-obat-border/70 py-2 last:border-b-0">
              {editingSectorId === center.id ? (
                <form onSubmit={(event) => handleUpdateSector(event, center)} className="flex w-full items-center gap-2">
                  <input
                    type="text"
                    required
                    maxLength={128}
                    autoFocus
                    value={editingSectorName}
                    onChange={(event) => setEditingSectorName(event.target.value)}
                    className="h-9 w-full max-w-md rounded-lg border border-obat-border px-3 text-sm outline-none focus:border-obat-blue focus:ring-1 focus:ring-obat-blue"
                  />
                  <button type="submit" disabled={isSavingSector} title="حفظ التعديل" className="rounded-lg p-2 text-green-600 hover:bg-green-50 disabled:opacity-50">
                    <Check className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => setEditingSectorId(null)} title="إلغاء" className="rounded-lg p-2 text-gray-400 hover:bg-gray-100">
                    <X className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <>
                  <span className="text-sm font-medium text-gray-700">{center.name}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSectorId(center.id);
                        setEditingSectorName(center.name);
                      }}
                      title="تعديل المركز"
                      className="rounded-lg p-2 text-gray-400 hover:bg-obat-gray hover:text-obat-blue"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSector(center)}
                      title="حذف المركز"
                      className="rounded-lg p-2 text-gray-300 hover:bg-red-50 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
          {centers.length === 0 && (
            <p className="py-4 text-xs text-gray-400">لا توجد مراكز مسجلة.</p>
          )}
        </div>
      </section>

      <section className="mb-8 rounded-xl border border-obat-border bg-white p-5 md:p-6">
        <h2 className="mb-5 text-sm font-bold text-obat-dark">إنشاء مستخدم جديد</h2>
        <form onSubmit={handleCreateUser} className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="new-user-name" className="text-xs font-bold text-gray-600">اسم المستخدم</label>
            <input
              id="new-user-name"
              type="text"
              required
              maxLength={128}
              autoComplete="off"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="w-full rounded-lg border border-obat-border bg-white p-3 text-sm outline-none focus:border-obat-blue focus:ring-1 focus:ring-obat-blue"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new-user-password" className="text-xs font-bold text-gray-600">كلمة المرور (8 أحرف على الأقل)</label>
            <input
              id="new-user-password"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-lg border border-obat-border bg-white p-3 text-sm outline-none focus:border-obat-blue focus:ring-1 focus:ring-obat-blue"
            />
          </div>

          <fieldset className="space-y-3 md:col-span-2">
            <legend className="text-xs font-bold text-gray-600">المراكز التي يمكن للمستخدم الوصول إليها</legend>
            {availableSectors.length === 0 ? (
              <p className="text-xs text-gray-400">لا توجد مراكز متاحة لهذا الحساب.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {availableSectors.map(sector => (
                  <label key={sector} className="flex cursor-pointer items-center gap-2 rounded-lg border border-obat-border p-3 text-sm text-gray-700 hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={selectedSectors.includes(sector)}
                      onChange={() => toggleSector(sector)}
                      className="h-4 w-4 accent-obat-blue"
                    />
                    <span>{sector}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={isSaving || availableSectors.length === 0}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-obat-blue px-5 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              إنشاء المستخدم
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border border-obat-border bg-white">
        <div className="border-b border-obat-border px-5 py-4">
          <h2 className="text-sm font-bold text-obat-dark">الحسابات المسجلة</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-right">
            <thead className="bg-obat-gray/50">
              <tr>
                <th className="px-5 py-3 text-xs font-bold text-gray-500">اسم المستخدم</th>
                <th className="px-5 py-3 text-xs font-bold text-gray-500">الدور</th>
                <th className="px-5 py-3 text-xs font-bold text-gray-500">المراكز</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obat-border">
              {users.map(account => (
                <tr key={account.id}>
                  <td className="px-5 py-3 text-sm font-semibold text-obat-dark">{account.email}</td>
                  <td className="px-5 py-3 text-xs text-gray-600">{account.role === 'admin' ? 'مدير' : 'مستخدم'}</td>
                  <td className="px-5 py-3 text-xs text-gray-600">{account.sectors.join('، ') || '—'}</td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-5 py-8 text-center text-sm text-gray-400">لا يوجد مستخدمون</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};