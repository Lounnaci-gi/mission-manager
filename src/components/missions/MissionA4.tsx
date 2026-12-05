import { QRCodeSVG } from "qrcode.react";
import { Shield, MapPin, Car } from "lucide-react";
import { Mission } from "../../types";

export const MissionA4 = ({ mission }: { mission: Partial<Mission> }) => {
  const qrData = JSON.stringify({
    ref: mission.reference,
    emp: mission.employeeName,
    dest: mission.locations?.join(", "),
    dates: mission.isIndefinite
      ? `${mission.startDate} - INDEFINITE`
      : `${mission.startDate} - ${mission.endDate}`,
  });

  return (
    <div
      className="w-[210mm] h-[297mm] bg-white text-slate-900 p-[20mm] flex flex-col font-sans border border-gray-100 shadow-2xl origin-top print:border-0 print:shadow-none overflow-hidden relative"
      id="mission-card"
      dir="rtl"
    >
      {/* Background Watermark */}
      <div className="absolute inset-0 flex items-center justify-center opacity-[0.02] pointer-events-none select-none">
        <p className="text-[120px] font-black rotate-[-45deg] uppercase tracking-[0.5em] text-slate-900">
          OFFICIAL
        </p>
      </div>

      {/* Top Header Section */}
      <div className="relative z-10 border-b-2 border-slate-900 pb-10 mb-12">
        <div className="flex justify-between items-end mb-8">
          <div className="text-right space-y-1">
            <h1 className="text-2xl font-black text-slate-900 leading-tight">
              الجمهورية الجزائرية الديمقراطية الشعبية
            </h1>
            <p className="text-md font-bold text-slate-500 uppercase tracking-widest italic">
              Democratic and Popular Republic of Algeria
            </p>
          </div>
          <div className="w-24 h-24 bg-white border-2 border-slate-200 rounded-full flex items-center justify-center p-3">
            <img src="/logo.png" alt="شعار المؤسسة" className="w-full h-full object-contain" />
          </div>
        </div>

        <div className="flex justify-between items-center bg-slate-900 text-white px-8 py-6 rounded-sm shadow-lg">
          <div className="space-y-1">
            <h2 className="text-3xl font-black tracking-tighter uppercase">
              أمر بمهمة
            </h2>
            <p className="text-xs text-slate-400 font-mono tracking-[0.3em] uppercase">
              MISSION AUTHORIZATION ORDER
            </p>
          </div>
          <div className="text-left font-mono">
            <p className="text-[10px] text-slate-400 font-bold mb-1">
              REF. NUMBER
            </p>
            <p className="text-xl font-black tracking-widest">
              {mission.reference || "---"}
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Sections */}
      <div className="flex-1 space-y-16 relative z-10">
        {/* Section: Employee Matrix */}
        <section className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-[2px] bg-indigo-600" />
            <h3 className="text-sm font-black text-indigo-600 uppercase tracking-[0.3em]">
              بيانات الموظف / PERSONNEL DATA
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-px bg-slate-200 border border-slate-200 overflow-hidden rounded-sm">
            {[
              {
                label: "الاسم واللقب / FULL NAME",
                value: mission.employeeName,
                large: true,
              },
              {
                label: "الوظيفة / POSITION",
                value: mission.employeePosition || "---",
                large: true,
              },
              {
                label: "فترة المهمة من / START DATE",
                value: mission.startDate,
              },
              {
                label: "إلى غاية / END DATE",
                value: mission.isIndefinite ? "أجل غير مسمى" : mission.endDate,
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className={`bg-white p-6 ${item.large ? "col-span-1" : ""}`}
              >
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                  {item.label}
                </p>
                <p className="text-xl font-extrabold text-slate-900">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Section: Mission Scope */}
        <section className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-[2px] bg-slate-900" />
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-[0.3em]">
              طبيعة المهمة / MISSION SCOPE
            </h3>
          </div>
          <div className="bg-slate-50 border-r-8 border-slate-900 p-8 rounded-sm">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">
              التوصيف التقني للمهمة / TECHNICAL DESCRIPTION
            </p>
            <p className="text-xl leading-relaxed text-slate-700 font-medium whitespace-pre-wrap">
              {mission.nature}
            </p>
          </div>
        </section>

        {/* Section: Logistics */}
        <section className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-[2px] bg-indigo-600" />
            <h3 className="text-sm font-black text-indigo-600 uppercase tracking-[0.3em]">
              اللوجستيات / LOGISTICS & TRAVEL
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-8">
            <div className="p-8 border-2 border-slate-100 rounded-sm bg-white shadow-sm flex flex-col justify-between">
              <div className="flex items-center gap-4 mb-6">
                <MapPin className="w-6 h-6 text-indigo-600" />
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  الوجهات / DESTINATIONS
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {mission.locations?.map((loc, i) => (
                  <span
                    key={i}
                    className="px-3 py-1 bg-slate-900 text-white rounded-sm text-xs font-bold"
                  >
                    {loc}
                  </span>
                ))}
              </div>
            </div>
            <div className="p-8 border-2 border-slate-100 rounded-sm bg-white shadow-sm flex flex-col justify-between">
              <div className="flex items-center gap-4 mb-6">
                <Car className="w-6 h-6 text-indigo-600" />
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  وسيلة النقل / TRANSPORTATION
                </p>
              </div>
              <p className="text-2xl font-black text-slate-900">
                {mission.transportMode === "service_car"
                  ? "سيارة المصلحة"
                  : mission.transportMode === "train"
                    ? "القطار"
                    : mission.transportMode === "plane"
                      ? "النقل الجوي"
                      : mission.transportMode || "---"}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Legal Footer */}
      <div className="mt-auto pt-12 border-t-4 border-slate-900 flex justify-between items-start">
        <div className="space-y-6">
          <div className="bg-white p-3 border border-slate-200 inline-block shadow-lg">
            <QRCodeSVG value={qrData} size={120} level="M" />
          </div>
          <div className="space-y-1">
            <p className="text-[8px] font-black text-slate-400 uppercase tracking-[0.3em]">
              SECURE VERIFICATION CODE
            </p>
            <p className="text-[10px] font-mono text-slate-600 font-bold tracking-tighter">
              AUI-{mission.reference?.replace(/\//g, "-")}-2026
            </p>
          </div>
        </div>

        <div className="text-center w-[300px] space-y-12">
          <div className="space-y-2">
            <p className="text-xs font-black text-slate-900 uppercase tracking-[0.2em]">
              الإمضاء والختم / SIGNATURE & STAMP
            </p>
            <p className="text-[9px] text-slate-400 font-bold italic leading-tight">
              This document is electronically generated and verified by the Unified Personnel Management System.
            </p>
          </div>
          <div className="h-24 flex items-center justify-center opacity-5">
            <Shield className="w-20 h-20 text-slate-900" />
          </div>
          <div className="py-2 border-y border-slate-100 text-[10px] font-black text-indigo-600 tracking-widest">
            DIGITALLY SIGNED AT {new Date().toLocaleTimeString()}
          </div>
        </div>
      </div>
    </div>
  );
};
