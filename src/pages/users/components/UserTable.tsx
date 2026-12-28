import React, { useEffect, useState } from "react";
import {
  ArrowDown, ArrowUp, ArrowUpDown, Edit2, Eye, MessageCircle, MoreVertical, ToggleLeft, ToggleRight,
} from "lucide-react";
import type { User } from "../../../types";
import {
  ROLE_LABELS, type SortDir, type SortKey, formatPhone, fullName, initials, kenyanDigits, roleKey,
} from "../userUtils";

interface Props {
  users: User[];          // the rows of the current page
  view: "list" | "grid";
  isLoading: boolean;
  selected: Set<string>;
  duplicates: Set<string>;
  sortKey: SortKey;
  sortDir: SortDir;
  isSelf: (user: User) => boolean;
  onSort: (key: SortKey) => void;
  onSelect: (ids: string[], on: boolean) => void;
  onViewDetails: (user: User) => void;
  onEdit: (user: User) => void;
  onToggleStatus: (user: User) => void;
}

const AVATARS = [
  "from-indigo-500 to-blue-500", "from-sky-500 to-cyan-500", "from-emerald-500 to-teal-500",
  "from-orange-500 to-amber-500", "from-rose-500 to-pink-500", "from-violet-500 to-purple-500",
];

const ROLE_PILLS = {
  customer: "bg-sky-50 text-sky-700 border-sky-200",
  vendor: "bg-indigo-50 text-indigo-700 border-indigo-200",
  rider: "bg-amber-50 text-amber-700 border-amber-200",
  admin: "bg-purple-50 text-purple-700 border-purple-200",
};

const joined = (u: User, options: Intl.DateTimeFormatOptions) =>
  u.created_at ? new Date(u.created_at).toLocaleString("en-KE", options) : "—";

function Avatar({ user }: { user: User }) {
  return (
    <span
      className={`w-9 h-9 rounded-xl bg-gradient-to-br ${AVATARS[(Number(user.id) || 0) % AVATARS.length]}
                  flex items-center justify-center text-white text-[12px] font-bold shrink-0 shadow-sm`}
    >
      {initials(user)}
    </span>
  );
}

function RolePill({ role }: { role?: string }) {
  const key = roleKey(role);
  return (
    <span className={`inline-flex px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${ROLE_PILLS[key]}`}>
      {ROLE_LABELS[key]}
    </span>
  );
}

function StatusPill({ status }: { status?: string }) {
  const active = status === "active";
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold
                  ${active ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-rose-500"}`} />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function Phone({ user }: { user: User }) {
  const digits = kenyanDigits(user.phone_number);
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-slate-500 tabular-nums">
      {formatPhone(user.phone_number) || "No phone"}
      {digits && (
        <a
          href={`https://wa.me/${digits}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`WhatsApp ${fullName(user)}`}
          title="Open in WhatsApp"
          className="p-1 -m-1 text-emerald-600 hover:text-emerald-700"
        >
          <MessageCircle className="w-3.5 h-3.5" />
        </a>
      )}
    </span>
  );
}

// Positioned with `fixed` so the table's scroll container cannot clip it.
function RowMenu({ user, isSelf, onViewDetails, onEdit, onToggleStatus }: {
  user: User;
  isSelf: boolean;
  onViewDetails: () => void;
  onEdit: () => void;
  onToggleStatus: () => void;
}) {
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  const active = user.status === "active";

  useEffect(() => {
    if (!at) return;
    const close = () => setAt(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [at]);

  const item = "w-full flex items-center gap-3 px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40";

  return (
    <>
      <button
        type="button"
        aria-label={`Actions for ${fullName(user)}`}
        onClick={e => {
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          const height = 132;
          setAt(at ? null : {
            top: r.bottom + height > window.innerHeight ? r.top - height : r.bottom + 4,
            right: window.innerWidth - r.right,
          });
        }}
        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
      >
        <MoreVertical className="w-4 h-4" />
      </button>
      {at && (
        <div style={at} className="fixed w-44 bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-1">
          <button type="button" className={item} onClick={onViewDetails}>
            <Eye className="w-4 h-4 text-indigo-400" /> View details
          </button>
          <button type="button" className={item} onClick={onEdit}>
            <Edit2 className="w-4 h-4 text-blue-400" /> Edit user
          </button>
          <button
            type="button"
            className={item}
            onClick={onToggleStatus}
            disabled={isSelf && active}
            title={isSelf && active ? "You cannot deactivate your own account" : undefined}
          >
            {active
              ? <><ToggleLeft className="w-4 h-4 text-amber-500" /> Deactivate</>
              : <><ToggleRight className="w-4 h-4 text-emerald-500" /> Activate</>}
          </button>
        </div>
      )}
    </>
  );
}

const UserTable: React.FC<Props> = ({
  users, view, isLoading, selected, duplicates, sortKey, sortDir, isSelf,
  onSort, onSelect, onViewDetails, onEdit, onToggleStatus,
}) => {
  if (isLoading) {
    return (
      <div className="p-5 space-y-3 animate-pulse" aria-label="Loading users">
        {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-xl bg-slate-100" />)}
      </div>
    );
  }
  if (users.length === 0) {
    return (
      <div className="px-5 py-16 text-center">
        <p className="text-[14px] font-semibold text-slate-600">No users found</p>
        <p className="text-[12px] text-slate-400 mt-1">Try adjusting your search or filters.</p>
      </div>
    );
  }

  const menu = (u: User) => (
    <RowMenu
      user={u}
      isSelf={isSelf(u)}
      onViewDetails={() => onViewDetails(u)}
      onEdit={() => onEdit(u)}
      onToggleStatus={() => onToggleStatus(u)}
    />
  );

  const check = (u: User) => (
    <input
      type="checkbox"
      aria-label={`Select ${fullName(u)}`}
      checked={selected.has(String(u.id))}
      onChange={e => onSelect([String(u.id)], e.target.checked)}
      className="w-4 h-4 accent-indigo-600"
    />
  );

  const name = (u: User) => (
    <div className="flex items-center gap-3 min-w-0">
      <Avatar user={u} />
      <div className="min-w-0">
        <button
          type="button"
          onClick={() => onViewDetails(u)}
          className="block max-w-full truncate text-left text-[13.5px] font-semibold text-slate-800 hover:text-indigo-600"
        >
          {fullName(u)}
        </button>
        <p className="text-[11px] text-slate-400">
          #{u.id}
          {isSelf(u) && <span className="text-indigo-600 font-semibold"> · You</span>}
          {duplicates.has(String(u.id)) && <span className="text-amber-600 font-semibold"> · Shared name</span>}
        </p>
      </div>
    </div>
  );

  const cards = (
    <div className={`grid gap-3 p-3 sm:p-4 bg-slate-50/60 ${view === "grid" ? "sm:grid-cols-2 xl:grid-cols-3" : "md:hidden"}`}>
      {users.map(u => (
        <div key={u.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
          <div className="flex items-start gap-3">
            <span className="pt-2.5">{check(u)}</span>
            <div className="flex-1 min-w-0">{name(u)}</div>
            {menu(u)}
          </div>
          <div className="space-y-1">
            <p className="text-[13px] text-slate-700 truncate">{u.email || "No email"}</p>
            <Phone user={u} />
          </div>
          <div className="flex items-center gap-2">
            <RolePill role={u.role} />
            <StatusPill status={u.status} />
            <span className="ml-auto text-[11px] text-slate-400">
              {joined(u, { day: "numeric", month: "short", year: "numeric" })}
            </span>
          </div>
        </div>
      ))}
    </div>
  );

  if (view === "grid") return cards;

  const ids = users.map(u => String(u.id));
  const header = (label: string, key: SortKey) => {
    const Icon = sortKey !== key ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th
        aria-sort={sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
        className="px-4 py-3 text-left"
      >
        <button
          type="button"
          onClick={() => onSort(key)}
          className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800"
        >
          {label}
          <Icon className={`w-3 h-3 ${sortKey === key ? "text-indigo-600" : "text-slate-300"}`} />
        </button>
      </th>
    );
  };

  return (
    <>
      {cards}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead className="bg-slate-50/80 border-y border-slate-100">
            <tr>
              <th className="pl-5 pr-1 py-3 w-10 text-left">
                <input
                  type="checkbox"
                  aria-label="Select all users on this page"
                  checked={ids.every(id => selected.has(id))}
                  onChange={e => onSelect(ids, e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
              </th>
              {header("User", "name")}
              <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">Contact</th>
              {header("Role", "role")}
              {header("Status", "status")}
              {header("Joined", "joined")}
              <th className="px-5 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-slate-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map(u => (
              <tr key={u.id} className={selected.has(String(u.id)) ? "bg-indigo-50/50" : "hover:bg-slate-50/60"}>
                <td className="pl-5 pr-1 py-3">{check(u)}</td>
                <td className="px-4 py-3 max-w-[240px]">{name(u)}</td>
                <td className="px-4 py-3 max-w-[220px]">
                  <p className="text-[13px] text-slate-700 truncate" title={u.email}>{u.email || "—"}</p>
                  <Phone user={u} />
                </td>
                <td className="px-4 py-3"><RolePill role={u.role} /></td>
                <td className="px-4 py-3"><StatusPill status={u.status} /></td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <p className="text-[12.5px] text-slate-700">{joined(u, { day: "numeric", month: "short", year: "numeric" })}</p>
                  {u.created_at && <p className="text-[11px] text-slate-400">{joined(u, { hour: "2-digit", minute: "2-digit" })}</p>}
                </td>
                <td className="px-5 py-3 text-right">{menu(u)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};

export default UserTable;
