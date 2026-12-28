import React, { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, LayoutGrid, List, RefreshCw, Search, UserPlus, X } from "lucide-react";
import toast from "react-hot-toast";
import type { UpdateUserData, User } from "../../types";

import UserModal from "./components/UserModal";
import UserDetailsModal from "./components/UserDetailsModal";
import UserTable from "./components/UserTable";
import UserOverview from "./components/UserOverview";
import ExportButton, { exportCsv } from "./components/ExportButton";
import {
  type Filters, NO_FILTERS, ROLE_LABELS, type RoleKey, type SortDir, type SortKey,
  duplicateNameIds, filterUsers, fullName, sortUsers,
} from "./userUtils";
import { createUser, listUsers, updateUser, updateUserStatus } from "../../services/userService";
import { getAccount, isSuperAdmin } from "../../services/authService";

const errorText = (err: any, fallback: string) => err?.response?.data?.error || err?.message || fallback;

const UsersPage: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "joined", dir: "desc" });
  const [view, setView] = useState<"list" | "grid">("list");
  const [showChart, setShowChart] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ user?: User } | null>(null);
  const [viewing, setViewing] = useState<User | undefined>();
  const searchRef = useRef<HTMLInputElement>(null);

  const ownEmail = String(getAccount()?.email ?? "").toLowerCase();
  const isSelf = (u: User) => !!ownEmail && (u.email ?? "").toLowerCase() === ownEmail;

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const res = await listUsers();
      setUsers(res.data || []);
      setSelected(new Set());
    } catch (err) {
      toast.error(errorText(err, "Failed to load users"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchUsers(); }, []);

  // "/" focuses search, "n" opens a new user
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (editing || viewing) return;
      if (e.key === "/") { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key.toLowerCase() === "n") { e.preventDefault(); setEditing({}); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [editing, viewing]);

  const duplicates = useMemo(() => duplicateNameIds(users), [users]);
  const filtered = useMemo(
    () => sortUsers(filterUsers(users, filters, duplicates), sort.key, sort.dir),
    [users, filters, duplicates, sort],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize);
  const selectedUsers = users.filter(u => selected.has(String(u.id)));

  // Changing what is shown clears the selection, so bulk actions never touch hidden rows.
  const applyFilters = (next: Filters) => { setFilters(next); setPage(1); setSelected(new Set()); };

  const handleSort = (key: SortKey) => {
    setSort(s => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" }));
    setPage(1);
  };

  const handleSelect = (ids: string[], on: boolean) =>
    setSelected(prev => {
      const next = new Set(prev);
      ids.forEach(id => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const handleSaveUser = async (data: Partial<User> & { password?: string; admin_role?: string }) => {
    try {
      setSaving(true);
      if (editing?.user) {
        const payload: Partial<UpdateUserData> & { admin_role?: string } = {
          fullName: data.fullName,
          email: data.email,
          phone_number: data.phone_number,
          ...(data.role && { role: data.role as any }),
          ...(data.status && { status: data.status as any }),
          ...(data.password && { password: data.password }),
          ...(data.admin_role && { admin_role: data.admin_role }),
        };
        await updateUser(editing.user.id!, payload);
        toast.success("User updated");
      } else {
        const { fullName, email, phone_number, password, role, status, admin_role } = data;
        if (!fullName || (!email && !phone_number) || !password || !role) throw new Error("Missing required fields");
        await createUser({
          fullName, email, phone_number, password,
          role: role as any,
          status: (status || "active") as any,
          ...(admin_role && { admin_role }),
        });
        toast.success("User created");
      }
      setEditing(null);
      await fetchUsers();
    } catch (err) {
      toast.error(errorText(err, "Failed to save user"));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (user: User) => {
    const next = user.status === "active" ? "inactive" : "active";
    if (next === "inactive" && !window.confirm(`Deactivate ${fullName(user)}? They will not be able to sign in.`)) return;
    try {
      await updateUserStatus(user.id!, next);
      toast.success(`User ${next === "active" ? "activated" : "deactivated"}`);
      await fetchUsers();
    } catch (err) {
      toast.error(errorText(err, "Failed to update status"));
    }
  };

  const handleBulkStatus = async (status: "active" | "inactive") => {
    const targets = selectedUsers.filter(u => u.status !== status && !(status === "inactive" && isSelf(u)));
    if (targets.length === 0) { toast("Nothing to change"); return; }
    const verb = status === "active" ? "Activate" : "Deactivate";
    if (!window.confirm(`${verb} ${targets.length} ${targets.length === 1 ? "account" : "accounts"}?`)) return;
    setSaving(true);
    let failed = 0;
    for (const u of targets) {
      try { await updateUserStatus(u.id!, status); } catch { failed++; }
    }
    setSaving(false);
    if (failed) toast.error(`${failed} of ${targets.length} could not be updated`);
    else toast.success(`${targets.length} ${status === "active" ? "activated" : "deactivated"}`);
    await fetchUsers();
  };

  const active = !!(filters.search || filters.status || filters.role || filters.duplicatesOnly);
  const control = "h-10 rounded-xl border border-slate-200 bg-slate-50 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300";

  return (
    <>
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Users</h2>
          <p className="text-[13px] text-slate-500 mt-1">Manage customers, vendors, riders and administrators in one place.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowChart(s => !s)}
            aria-pressed={showChart}
            className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border text-[13px] font-medium shadow-sm transition
                        ${showChart ? "bg-indigo-50 border-indigo-300 text-indigo-700" : "bg-white border-slate-200 text-slate-700 hover:border-indigo-300"}`}
          >
            <BarChart3 className="w-4 h-4" /> Insights
          </button>
          <ExportButton filtered={filtered} all={users} />
          <button
            type="button"
            onClick={() => setEditing({})}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-700 hover:to-indigo-600 text-white text-[13px] font-semibold shadow-md shadow-indigo-200 transition"
          >
            <UserPlus className="w-4 h-4" /> Add User
          </button>
        </div>
      </div>

      <UserOverview
        users={users}
        filters={filters}
        duplicateCount={duplicates.size}
        showChart={showChart}
        onFilter={applyFilters}
      />

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-3 sm:p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            ref={searchRef}
            value={filters.search}
            onChange={e => applyFilters({ ...filters, search: e.target.value })}
            placeholder="Search by name, email, phone or #ID…"
            aria-label="Search users"
            className={`${control} w-full pl-10 pr-10`}
          />
          {filters.search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => applyFilters({ ...filters, search: "" })}
              className="absolute right-3 top-3 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <select
            aria-label="Filter by status"
            value={filters.status}
            onChange={e => applyFilters({ ...filters, status: e.target.value as Filters["status"] })}
            className={`${control} px-3 flex-1 min-w-0 md:min-w-[140px]`}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <select
            aria-label="Filter by role"
            value={filters.role}
            onChange={e => applyFilters({ ...filters, role: e.target.value as Filters["role"] })}
            className={`${control} px-3 flex-1 min-w-0 md:min-w-[140px]`}
          >
            <option value="">All roles</option>
            {(Object.keys(ROLE_LABELS) as RoleKey[]).map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select>
          <div className="hidden md:flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {([["list", List], ["grid", LayoutGrid]] as const).map(([mode, Icon]) => (
              <button
                key={mode}
                type="button"
                aria-label={`${mode === "list" ? "List" : "Grid"} view`}
                aria-pressed={view === mode}
                onClick={() => setView(mode)}
                className={`w-8 rounded-lg flex items-center justify-center ${view === mode ? "bg-white text-indigo-600 shadow-sm" : "text-slate-400"}`}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Refresh"
            onClick={fetchUsers}
            disabled={loading}
            className={`${control} w-10 shrink-0 flex items-center justify-center hover:bg-slate-100 disabled:opacity-50`}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {selectedUsers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900 text-white px-4 py-3 text-[13px]">
          <span className="font-semibold mr-auto">{selectedUsers.length} selected</span>
          <button type="button" disabled={saving} onClick={() => handleBulkStatus("active")} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 font-medium disabled:opacity-50">Activate</button>
          <button type="button" disabled={saving} onClick={() => handleBulkStatus("inactive")} className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 font-medium disabled:opacity-50">Deactivate</button>
          <button type="button" onClick={() => exportCsv(selectedUsers)} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-medium">Export</button>
          <button type="button" onClick={() => setSelected(new Set())} className="px-2 py-1.5 text-slate-300 hover:text-white">Clear</button>
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-bold text-slate-900">
              {filters.duplicatesOnly ? "Accounts that share a name" : "All Users"}
            </h3>
            <p className="text-[12px] text-slate-500">
              {loading ? "Loading…" : `${filtered.length} ${filtered.length === 1 ? "user" : "users"} found`}
              {filters.duplicatesOnly && " · check before assuming they are the same person"}
            </p>
          </div>
          {active && (
            <button type="button" onClick={() => applyFilters(NO_FILTERS)} className="text-[12px] font-medium text-indigo-600 hover:text-indigo-800 shrink-0">
              Clear filters
            </button>
          )}
        </div>

        <UserTable
          users={rows}
          view={view}
          isLoading={loading}
          selected={selected}
          duplicates={duplicates}
          sortKey={sort.key}
          sortDir={sort.dir}
          isSelf={isSelf}
          onSort={handleSort}
          onSelect={handleSelect}
          onViewDetails={setViewing}
          onEdit={user => setEditing({ user })}
          onToggleStatus={handleToggleStatus}
        />

        {!loading && filtered.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-[12px] text-slate-500">
            <div className="flex items-center gap-3">
              <span>
                Showing {(current - 1) * pageSize + 1}–{Math.min(current * pageSize, filtered.length)} of {filtered.length}
              </span>
              <label className="flex items-center gap-1.5">
                Rows:
                <select
                  value={pageSize}
                  onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
                  className="rounded-lg border border-slate-200 bg-white px-1.5 py-1"
                >
                  {[12, 25, 50].map(n => <option key={n}>{n}</option>)}
                </select>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)} className="px-3 py-1.5 rounded-lg border border-slate-200 font-medium disabled:opacity-40">Previous</button>
              <span className="tabular-nums">{current} / {pages}</span>
              <button type="button" disabled={current >= pages} onClick={() => setPage(current + 1)} className="px-3 py-1.5 rounded-lg border border-slate-200 font-medium disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>

    </div>

      {/* Outside the spaced column, so the overlays get no top margin */}
      <UserModal
        isOpen={!!editing}
        user={editing?.user}
        canManageAdmins={isSuperAdmin()}
        onClose={() => setEditing(null)}
        onSave={handleSaveUser}
        loading={saving}
      />
      <UserDetailsModal isOpen={!!viewing} user={viewing as any} onClose={() => setViewing(undefined)} />
    </>
  );
};

export default UsersPage;
