import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Database, Download, FileText } from "lucide-react";
import type { User } from "../../../types";
import { fullName, toCsv } from "../userUtils";

interface Props {
  filtered: User[];
  all: User[];
}

export function downloadFile(content: string, name: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8;` }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const exportCsv = (users: User[]) =>
  downloadFile("\uFEFF" + toCsv(users), `aquagas_users_${today()}.csv`, "text/csv");

const today = () => new Date().toISOString().slice(0, 10);

const exportJson = (users: User[]) =>
  downloadFile(
    JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        total: users.length,
        users: users.map(u => ({
          id: u.id,
          name: fullName(u),
          email: u.email,
          phone_number: u.phone_number,
          role: u.role,
          status: u.status,
          wallet_balance: u.walletBalance,
          last_login: u.lastLogin,
          joined: u.created_at,
        })),
      },
      null,
      2,
    ),
    `aquagas_users_${today()}.json`,
    "application/json",
  );

const ExportButton: React.FC<Props> = ({ filtered, all }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const items = [
    { label: "Export filtered CSV", icon: FileText, run: () => exportCsv(filtered), disabled: !filtered.length },
    { label: "Export all users CSV", icon: Database, run: () => exportCsv(all), disabled: !all.length },
    { label: "Export all users JSON", icon: Database, run: () => exportJson(all), disabled: !all.length },
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl bg-white border border-slate-200
                   text-slate-700 text-[13px] font-medium shadow-sm hover:bg-slate-50 transition"
      >
        <Download className="w-4 h-4 text-slate-500" />
        Export
        <span className="min-w-[22px] px-1.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">
          {filtered.length}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
      </button>

      {open && (
        <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-30">
          {items.map(({ label, icon: Icon, run, disabled }) => (
            <button
              key={label}
              type="button"
              disabled={disabled}
              onClick={() => { run(); setOpen(false); }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-slate-700
                         hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-40 transition"
            >
              <Icon className="w-4 h-4 text-slate-400" />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ExportButton;
