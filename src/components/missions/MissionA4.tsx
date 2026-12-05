import { QRCodeSVG } from "qrcode.react";
import { createPortal } from "react-dom";
import { Mission } from "../../types";

const formatDate = (value?: string) => {
  const date = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return date ? `${date[3]}/${date[2]}/${date[1]}` : value || "—";
};

const getTransportLabel = (transportMode?: string) => {
  switch (transportMode) {
    case "service_car":
      return "سيارة المصلحة";
    case "train":
      return "القطار";
    case "plane":
      return "النقل الجوي";
    default:
      return transportMode || "—";
  }
};

export const MissionA4 = ({ missions }: { missions: Partial<Mission>[] }) => {
  return createPortal(
      <div
        id="mission-print-root"
        className="fixed inset-0 z-[300] flex flex-col items-center overflow-auto bg-white"
      >
      <style>{`
        @page {
          size: A4 portrait;
          margin: 0;
        }

        @media print {
          html, body {
            width: 210mm !important;
            min-height: 297mm !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
          }

          body > *:not(#mission-print-root) {
            display: none !important;
          }

          #mission-print-root {
            position: static !important;
            right: auto !important;
            bottom: auto !important;
            display: block !important;
            width: 210mm !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            background: #fff !important;
          }

          #mission-print-root .mission-print-page {
            box-sizing: border-box !important;
            width: 210mm !important;
            height: 297mm !important;
            margin: 0 !important;
            border: 0 !important;
            overflow: hidden !important;
            box-shadow: none !important;
            page-break-after: always;
            break-after: page;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          #mission-print-root .mission-print-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>
        {missions.map((mission) => (
          <MissionA4Page
            key={mission.id || mission.reference || mission.employeeName}
            mission={mission}
          />
        ))}
      </div>
    , document.body
  );
};

const MissionA4Page = ({ mission }: { mission: Partial<Mission> }) => {
  const issueDate = formatDate(mission.createdAt || mission.startDate);
  const qrData = JSON.stringify({
    reference: mission.reference,
    employee: mission.employeeName,
    department: mission.employeeDepartment,
    position: mission.employeePosition,
    destinations: mission.locations?.join("، "),
    startDate: mission.startDate,
    endDate: mission.isIndefinite ? "غير محدد" : mission.endDate,
  });

  const fields = [
    { label: "الاسم واللقب", value: mission.employeeName },
    { label: "التعيين", value: mission.employeeDepartment },
    { label: "المهنة", value: mission.employeePosition },
    { label: "سبب التنقل", value: mission.nature },
    { label: "تاريخ الانطلاق", value: formatDate(mission.startDate) },
    {
      label: "تاريخ الرجوع",
      value: mission.isIndefinite ? "غير محدد" : formatDate(mission.endDate),
    },
    { label: "وسيلة النقل", value: getTransportLabel(mission.transportMode) },
    { label: "يسافر إلى", value: mission.locations?.filter(Boolean).join("، ") },
  ];

  return (
        <article
          className="mission-print-page box-border flex h-[297mm] w-[210mm] shrink-0 flex-col overflow-hidden bg-white px-[13mm] py-[10mm] font-sans text-slate-950 shadow-2xl"
          dir="rtl"
        >
          <header className="shrink-0">
            <div className="text-center text-[#0874a8]">
              <p className="text-[15px] font-bold leading-tight">
                الجمهورية الجزائرية الديمقراطية الشعبية
              </p>
              <p
                className="mt-1 text-[11px] font-semibold"
                dir="ltr"
              >
                République Algérienne Démocratique et Populaire
              </p>
            </div>

            <div className="mt-3 grid grid-cols-[1fr_27mm_1fr] items-center gap-2 border-b-2 border-[#0874a8] pb-2" dir="ltr">
              <div className="text-left text-[10px] font-bold leading-relaxed text-[#0874a8]" dir="ltr">
                <p>MINISTÈRE DE L’HYDRAULIQUE</p>
                <p className="text-[12px]">EP. ALGÉRIENNE DES EAUX</p>
              </div>
              <img
                src="/logo.png"
                alt="شعار الجزائرية للمياه"
                className="mx-auto h-[25mm] w-[25mm] object-contain"
              />
              <div className="text-right text-[13px] font-bold leading-relaxed text-[#0874a8]">
                <p>وزارة الري</p>
                <p className="text-[15px]">الجزائرية للمياه</p>
              </div>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 pt-2" dir="ltr">
              <div className="flex items-center gap-2">
                <div className="border border-[#0874a8] bg-white p-1">
                  <QRCodeSVG value={qrData} size={78} level="M" />
                </div>
                <p className="text-[9px] font-semibold text-slate-800" dir="ltr">
                  N°: {mission.reference || "—"}
                </p>
              </div>
              <h1 className="border-b-2 border-slate-950 px-5 pb-1 text-center text-[25px] font-black text-slate-950" dir="rtl">
                تكليف بمهمة
              </h1>
              <div className="text-right text-[12px] font-bold leading-relaxed text-slate-950" dir="rtl">
                <p>منطقة المدية</p>
                <p>وحدة المدية</p>
              </div>
            </div>
          </header>

          <section className="mt-5 flex-1">
            <div className="space-y-[2.5mm]">
              {fields.map((field) => (
                <div
                  key={field.label}
                  className="relative min-h-[15mm] border-b border-dotted border-slate-700 text-[12px] leading-relaxed"
                >
                  <span className="absolute bottom-0 right-0 translate-y-1/2 whitespace-nowrap bg-white px-1 font-bold">
                    {field.label}:
                  </span>
                  <span className="absolute bottom-0 left-1/2 max-w-[125mm] -translate-x-1/2 translate-y-1/2 whitespace-pre-wrap bg-white px-2 text-center font-medium">
                    {field.value || " "}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-8 flex items-end justify-between gap-6">
              <div className="min-w-[75mm] text-center">
                <p className="text-[13px] font-bold">الإمضاء والختم</p>
                <div className="h-[24mm]" />
              </div>
              <p className="pb-1 text-[12px] font-semibold">
                المدية في: {issueDate}
              </p>
            </div>
          </section>

          <footer className="shrink-0 border-t border-[#0874a8] pt-2 text-center text-[9px] font-semibold text-[#0874a8]">
            المؤسسة الجزائرية للمياه — وحدة المدية
          </footer>
        </article>
  );
};
