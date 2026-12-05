import { motion, AnimatePresence } from "motion/react";
import { Bell, Calendar, Edit2, Briefcase } from "lucide-react";
import { format } from "date-fns";
import { Notification } from "../../types";

interface NotificationBellProps {
  notifications: Notification[];
  show: boolean;
  setShow: (show: boolean) => void;
  onRead: (id: string) => void;
  onReadAll: () => void;
}

export const NotificationBell = ({
  notifications,
  show,
  setShow,
  onRead,
  onReadAll,
}: NotificationBellProps) => {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="relative">
      <button
        onClick={() => setShow(!show)}
        className="w-12 h-12 flex items-center justify-center bg-white border border-tech-line rounded-2xl text-gray-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm relative group active:scale-95"
      >
        <Bell className="w-5 h-5 group-hover:rotate-12 transition-transform" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 w-6 h-6 bg-indigo-600 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white shadow-lg ring-4 ring-indigo-50">
            {unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {show && (
          <>
            <div
              className="fixed inset-0 z-[110]"
              onClick={() => setShow(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="absolute left-0 mt-4 w-80 lg:w-96 glass-card rounded-3xl shadow-2xl shadow-indigo-100/50 z-[120] overflow-hidden border-tech-line"
              dir="rtl"
            >
              <div className="p-5 border-b border-tech-line bg-gray-50/50 flex justify-between items-center">
                <h3 className="font-black text-[10px] uppercase tracking-widest text-slate-900">
                  Notifications
                </h3>
                {unreadCount > 0 && (
                  <button
                    onClick={onReadAll}
                    className="text-[9px] font-black text-indigo-600 uppercase tracking-widest hover:underline"
                  >
                    Clear All
                  </button>
                )}
              </div>
              <div className="max-h-[400px] overflow-y-auto no-scrollbar">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center">
                    <Bell className="w-8 h-8 text-gray-200 mx-auto mb-2" />
                    <p className="text-xs text-gray-400">لا توجد تنبيهات</p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => onRead(n.id)}
                      className={`p-4 border-b border-gray-50 cursor-pointer transition-colors hover:bg-gray-50 ${!n.isRead ? "bg-indigo-50/30" : ""}`}
                    >
                      <div className="flex gap-3">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            n.type === "deadline"
                              ? "bg-amber-100 text-amber-600"
                              : n.type === "status_change"
                                ? "bg-blue-100 text-blue-600"
                                : "bg-indigo-100 text-indigo-600"
                          }`}
                        >
                          {n.type === "deadline" ? (
                            <Calendar className="w-4 h-4" />
                          ) : n.type === "status_change" ? (
                            <Edit2 className="w-4 h-4" />
                          ) : (
                            <Briefcase className="w-4 h-4" />
                          )}
                        </div>
                        <div className="flex-1 space-y-1 text-right">
                          <p className="text-xs font-bold text-slate-800">
                            {n.title}
                          </p>
                          <p className="text-[11px] text-gray-500 leading-relaxed">
                            {n.message}
                          </p>
                          <p className="text-[9px] text-gray-400 font-mono">
                            {format(new Date(n.createdAt), "yyyy-MM-dd HH:mm")}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
