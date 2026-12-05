import { motion, AnimatePresence } from "motion/react";
import { Trash2 } from "lucide-react";

interface ConfirmDialogProps {
  show: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
}

export const ConfirmDialog = ({
  show,
  onClose,
  onConfirm,
  title,
  message,
}: ConfirmDialogProps) => (
  <AnimatePresence>
    {show && (
      <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        />
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          className="bg-white rounded-3xl shadow-2xl relative z-10 w-full max-w-sm overflow-hidden"
          dir="rtl"
        >
          <div className="p-8 text-center">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <Trash2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">{title}</h3>
            <p className="text-gray-500 text-sm leading-relaxed">{message}</p>
          </div>
          <div className="flex border-t border-gray-100">
            <button
              onClick={onClose}
              className="flex-1 px-6 py-4 text-sm font-bold text-gray-500 hover:bg-gray-50 transition-colors border-l border-gray-100"
            >
              إلغاء
            </button>
            <button
              onClick={onConfirm}
              className="flex-1 px-6 py-4 text-sm font-bold text-red-600 hover:bg-red-50 transition-colors"
            >
              تأكيد الحذف
            </button>
          </div>
        </motion.div>
      </div>
    )}
  </AnimatePresence>
);
