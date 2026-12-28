// Pure helpers for the Users page. No React here so they can be tested with node.
import type { User } from "../../types";

export type RoleKey = "customer" | "vendor" | "rider" | "admin";
export type SortKey = "name" | "role" | "status" | "joined";
export type SortDir = "asc" | "desc";

export interface Filters {
  search: string;
  status: "" | "active" | "inactive";
  role: "" | RoleKey;
  duplicatesOnly: boolean;
}

export const NO_FILTERS: Filters = { search: "", status: "", role: "", duplicatesOnly: false };

export const ROLE_LABELS: Record<RoleKey, string> = {
  customer: "Customer",
  vendor: "Vendor",
  rider: "Rider",
  admin: "Admin",
};

export const roleKey = (role?: string): RoleKey => {
  const r = (role ?? "").toLowerCase();
  return r === "vendor" || r === "rider" || r === "admin" ? r : "customer";
};

export const fullName = (u: User): string =>
  u.fullName?.trim() ||
  `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() ||
  u.email?.split("@")[0] ||
  "No name";

export const initials = (u: User): string =>
  fullName(u).split(/\s+/).map(p => p[0]).join("").slice(0, 2).toUpperCase();

/** Kenyan numbers as 2547XXXXXXXX / 2541XXXXXXXX, otherwise null. */
export const kenyanDigits = (phone?: string | null): string | null => {
  const d = (phone ?? "").replace(/\D/g, "");
  const local = d.startsWith("254") ? d.slice(3) : d.startsWith("0") ? d.slice(1) : d;
  return /^[17]\d{8}$/.test(local) ? `254${local}` : null;
};

export const formatPhone = (phone?: string | null): string => {
  const d = kenyanDigits(phone);
  return d ? `+254 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}` : phone || "";
};

/** Ids of accounts whose full name is shared with another account. */
export const duplicateNameIds = (users: User[]): Set<string> => {
  const byName = new Map<string, string[]>();
  for (const u of users) {
    const key = `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim().toLowerCase().replace(/\s+/g, " ");
    if (!key) continue;
    byName.set(key, [...(byName.get(key) ?? []), String(u.id)]);
  }
  return new Set([...byName.values()].filter(ids => ids.length > 1).flat());
};

export const filterUsers = (users: User[], f: Filters, duplicates: Set<string>): User[] => {
  const q = f.search.trim().toLowerCase();
  const idQuery = q.startsWith("#") ? q.slice(1) : null;
  const phoneQuery = q.replace(/[\s+-]/g, "").replace(/^0/, "");
  return users.filter(u => {
    if (f.status && (u.status ?? "").toLowerCase() !== f.status) return false;
    if (f.role && roleKey(u.role) !== f.role) return false;
    if (f.duplicatesOnly && !duplicates.has(String(u.id))) return false;
    if (!q) return true;
    if (idQuery !== null) return String(u.id) === idQuery;
    return (
      fullName(u).toLowerCase().includes(q) ||
      (u.email ?? "").toLowerCase().includes(q) ||
      (u.phone_number ?? "").includes(q) ||
      (/^\d{4,}$/.test(phoneQuery) && (kenyanDigits(u.phone_number) ?? "").includes(phoneQuery))
    );
  });
};

export const sortUsers = (users: User[], key: SortKey, dir: SortDir): User[] => {
  const value = (u: User): string | number => {
    if (key === "name") return fullName(u).toLowerCase();
    if (key === "role") return roleKey(u.role);
    if (key === "status") return (u.status ?? "").toLowerCase();
    return u.created_at ? Date.parse(u.created_at) || 0 : 0;
  };
  const sign = dir === "asc" ? 1 : -1;
  return [...users].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    return x < y ? -sign : x > y ? sign : 0;
  });
};

/** Total accounts at the end of each month, from the first signup to the last. */
export const signupsByMonth = (users: User[]): { month: string; total: number }[] => {
  const months = users
    .map(u => (u.created_at ? new Date(u.created_at) : null))
    .filter((d): d is Date => !!d && !Number.isNaN(d.getTime()))
    .map(d => d.getFullYear() * 12 + d.getMonth())
    .sort((a, b) => a - b);
  if (months.length === 0) return [];
  const out: { month: string; total: number }[] = [];
  let i = 0;
  for (let m = months[0]; m <= months[months.length - 1]; m++) {
    while (i < months.length && months[i] <= m) i++;
    const label = new Date(Math.floor(m / 12), m % 12, 1)
      .toLocaleDateString("en-KE", { month: "short", year: "2-digit" });
    out.push({ month: label, total: i });
  }
  return out;
};

// A leading = + - @ makes spreadsheet programs run a cell as a formula.
export const csvCell = (value: string): string => {
  const safe = /^[=+\-@\t\r]/.test(value) && !/^\+[\d ]+$/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const toCsv = (users: User[]): string =>
  [
    ["Full Name", "Email", "Phone", "Role", "Status", "Wallet Balance (KES)", "Joined"],
    ...users.map(u => [
      fullName(u),
      u.email ?? "",
      u.phone_number ?? "",
      ROLE_LABELS[roleKey(u.role)],
      u.status ?? "",
      String(u.walletBalance ?? 0),
      u.created_at ? u.created_at.slice(0, 10) : "",
    ]),
  ].map(row => row.map(csvCell).join(",")).join("\n");
