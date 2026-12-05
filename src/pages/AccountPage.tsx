import { FormEvent, useEffect, useState } from 'react';
import { KeyRound, UserRound } from 'lucide-react';
import Swal from 'sweetalert2';
import { useApp } from '../context/AppContext';

export const AccountPage = () => {
  const { user, setUser } = useApp();
  const [username, setUsername] = useState(user?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setUsername(user?.email || '');
  }, [user?.email]);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (newPassword && newPassword !== confirmPassword) {
      await Swal.fire('كلمتا المرور غير متطابقتين', 'تأكد من إدخال كلمة المرور الجديدة نفسها في الحقلين.', 'warning');
      return;
    }
    if (username === user?.email && !newPassword) {
      await Swal.fire('لا توجد تغييرات', 'أدخل اسم مستخدم جديداً أو كلمة مرور جديدة.', 'info');
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch('/api/account', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: username,
          currentPassword,
          newPassword: newPassword || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Account update failed');

      setUser(data);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await Swal.fire({
        title: 'تم تحديث الحساب',
        icon: 'success',
        timer: 1600,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : 'حدث خطأ أثناء تحديث الحساب';
      await Swal.fire('تعذر تحديث الحساب', message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8" dir="rtl">
      <header className="mb-8 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-obat-blue/5 text-obat-blue">
          <UserRound className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-obat-dark">حسابي</h1>
          <p className="mt-1 text-xs text-gray-500">تحديث اسم المستخدم وكلمة المرور</p>
        </div>
      </header>

      <form onSubmit={handleSave} className="max-w-2xl space-y-6 rounded-xl border border-obat-border bg-white p-5 md:p-7">
        <div className="space-y-1.5">
          <label htmlFor="account-username" className="text-xs font-bold text-gray-600">اسم المستخدم</label>
          <input
            id="account-username"
            type="text"
            required
            maxLength={128}
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="h-11 w-full rounded-lg border border-obat-border px-3 text-sm text-left outline-none focus:border-obat-blue focus:ring-1 focus:ring-obat-blue"
            dir="ltr"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="current-password" className="text-xs font-bold text-gray-600">كلمة المرور الحالية</label>
          <input
            id="current-password"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            className="h-11 w-full rounded-lg border border-obat-border px-3 text-sm text-left outline-none focus:border-obat-blue focus:ring-1 focus:ring-obat-blue"
            dir="ltr"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="new-password" className="text-xs font-bold text-gray-600">كلمة المرور الجديدة</label>
            <input
              id="new-password"
              type="password"
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="h-11 w-full rounded-lg border border-obat-border px-3 text-sm text-left outline-none focus:border-obat-blue focus:ring-1 focus:ring-obat-blue"
              dir="ltr"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="confirm-password" className="text-xs font-bold text-gray-600">تأكيد كلمة المرور الجديدة</label>
            <input
              id="confirm-password"
              type="password"
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="h-11 w-full rounded-lg border border-obat-border px-3 text-sm text-left outline-none focus:border-obat-blue focus:ring-1 focus:ring-obat-blue"
              dir="ltr"
            />
          </div>
        </div>

        <div className="border-t border-obat-border pt-5">
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-obat-blue px-5 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" />
            حفظ التغييرات
          </button>
        </div>
      </form>
    </div>
  );
};