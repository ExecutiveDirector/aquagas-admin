import React, { useMemo } from "react";
import { ShieldCheck, Sparkles, UserCheck, UserX, Users } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { User } from "../../../types";
import { type Filters, NO_FILTERS, ROLE_LABELS, type RoleKey, roleKey, signupsByMonth } from "../userUtils";

interface Props {
  users: User[];
  filters: Filters;
  duplicateCount: number;
  showChart: boolean;
  onFilter: (filters: Filters) => void;
}

const ROLE_COLORS: Record<RoleKey, string> = {
  customer: "bg-sky-500",
  vendor: "bg-indigo-500",
  rider: "bg-amber-500",
  admin: "bg-purple-500",
};

const UserOverview: React.FC<Props> = ({ users, filters, duplicateCount, showChart, onFilter }) => {
  const active = users.filter(u => u.status === "active").length;
  const inactive = users.length - active;
  const admins = users.filter(u => roleKey(u.role) === "admin").length;
  const growth = useMemo(() => signupsByMonth(users), [users]);

  const only = (patch: Partial<Filters>) => onFilter({ ...NO_FILTERS, ...patch });
  const unfiltered = !filters.search && !filters.status && !filters.role && !filters.duplicatesOnly;

  const cards = [
    {
      label: "Total users", value: users.length, sub: "All registered", icon: Users,
      bar: "from-indigo-500 to-sky-400", tone: "bg-indigo-50 text-indigo-600", number: "text-slate-900",
      selected: unfiltered, onClick: () => only({}),
    },
    {
      label: "Active", value: active,
      sub: users.length ? `${Math.round((active / users.length) * 100)}% enabled` : "—",
      icon: UserCheck, bar: "from-emerald-500 to-teal-400", tone: "bg-emerald-50 text-emerald-600",
      number: "text-emerald-600", selected: filters.status === "active", onClick: () => only({ status: "active" }),
    },
    {
      label: "Inactive", value: inactive, sub: inactive ? "Disabled accounts" : "None disabled", icon: UserX,
      bar: "from-rose-500 to-orange-400", tone: "bg-rose-50 text-rose-600", number: "text-rose-600",
      selected: filters.status === "inactive", onClick: () => only({ status: "inactive" }),
    },
    {
      label: "Administrators", value: admins, sub: "Console access", icon: ShieldCheck,
      bar: "from-purple-500 to-fuchsia-400", tone: "bg-purple-50 text-purple-600", number: "text-purple-600",
      selected: filters.role === "admin", onClick: () => only({ role: "admin" }),
    },
  ];

  return (
    <div className="space-y-4">
      {(duplicateCount > 0 || inactive > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 text-white font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            Worth a look
          </span>
          {duplicateCount > 0 && (
            <button
              type="button"
              onClick={() => only({ duplicatesOnly: true })}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-amber-200 text-amber-800 font-medium shadow-sm hover:bg-amber-50"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              {duplicateCount} accounts share a name
            </button>
          )}
          {inactive > 0 && (
            <button
              type="button"
              onClick={() => only({ status: "inactive" })}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-rose-200 text-rose-700 font-medium shadow-sm hover:bg-rose-50"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              {inactive} inactive {inactive === 1 ? "account" : "accounts"}
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {cards.map(c => (
          <button
            key={c.label}
            type="button"
            onClick={c.onClick}
            aria-pressed={c.selected}
            className={`relative overflow-hidden text-left rounded-2xl bg-white border p-4 sm:p-5 shadow-sm transition hover:shadow-md
                        ${c.selected ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200/80"}`}
          >
            <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${c.bar}`} />
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">{c.label}</span>
                <span className={`block text-[30px] font-black leading-tight mt-1 ${c.number}`}>{c.value.toLocaleString()}</span>
                <span className="block text-[11px] text-slate-500">{c.sub}</span>
              </span>
              <span className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${c.tone}`}>
                <c.icon className="w-5 h-5" />
              </span>
            </span>
          </button>
        ))}
      </div>

      {users.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Directory mix</span>
            <div className="flex flex-wrap gap-3">
              {(Object.keys(ROLE_LABELS) as RoleKey[]).map(role => (
                <button
                  key={role}
                  type="button"
                  onClick={() => only({ role })}
                  className={`inline-flex items-center gap-1.5 text-[12px] hover:text-slate-900
                              ${filters.role === role ? "text-slate-900 font-semibold" : "text-slate-600"}`}
                >
                  <span className={`w-2 h-2 rounded-full ${ROLE_COLORS[role]}`} />
                  {ROLE_LABELS[role]}
                  <span className="text-slate-400">{users.filter(u => roleKey(u.role) === role).length}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-100">
            {(Object.keys(ROLE_LABELS) as RoleKey[]).map(role => (
              <div
                key={role}
                className={ROLE_COLORS[role]}
                style={{ width: `${(users.filter(u => roleKey(u.role) === role).length / users.length) * 100}%` }}
              />
            ))}
          </div>
        </div>
      )}

      {showChart && (
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
          <h3 className="text-[14px] font-bold text-slate-900">Account signups over time</h3>
          <p className="text-[12px] text-slate-500 mb-3">Total accounts by the end of each month</p>
          {growth.length === 0 ? (
            <p className="text-[13px] text-slate-400 py-8 text-center">No join dates recorded yet.</p>
          ) : (
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={growth} margin={{ top: 5, right: 8, bottom: 0, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="total" name="Accounts" stroke="#4f46e5" fill="#e0e7ff" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default UserOverview;
