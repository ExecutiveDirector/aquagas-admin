// Pure helpers for the Invitations page, kept free of React so node can test them.
import { csvCell, kenyanDigits } from "../users/userUtils.ts";

export const SIGNUP_LINK = "https://www.aquagas.co.ke/account/register";
export const EMAIL_BATCH = 30;

export interface Contact {
  name: string;
  phone: string; // digits with country code, or ""
  email: string; // lower case, or ""
  whatsappAt?: string;
  emailAt?: string;
  optedOut?: boolean;
}

export const contactKey = (c: Contact) => c.phone || c.email;

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i;

/** A Kenyan number, or a foreign one written with its + country code. */
export const phoneDigits = (value: string): string => {
  const v = value.trim();
  if (!/^\+?[\d\s().-]{9,20}$/.test(v)) return "";
  const kenyan = kenyanDigits(v);
  const digits = v.replace(/\D/g, "");
  if (v.startsWith("+") && !digits.startsWith("254")) return /^\d{9,15}$/.test(digits) ? digits : "";
  return kenyan ?? "";
};

const readRow = (cells: string[]) => {
  const phones: string[] = [];
  const emails: string[] = [];
  let name = "";
  for (const raw of cells) {
    const cell = raw.trim();
    if (!cell) continue;
    if (EMAIL.test(cell)) emails.push(cell.toLowerCase());
    else if (phoneDigits(cell)) phones.push(phoneDigits(cell));
    else if (!name && /\p{L}{2}/u.test(cell) && !cell.includes("@")) name = cell;
  }
  return { phones, emails, name };
};

/**
 * Turns rows from a file or pasted text into contacts. A row with several
 * numbers or addresses and no name is a plain list, so each becomes a contact.
 */
export const parseRows = (rows: unknown[][]): { contacts: Contact[]; unreadable: string[] } => {
  const contacts: Contact[] = [];
  const unreadable: string[] = [];
  rows.forEach((row, index) => {
    const cells = (row ?? []).map(c => (c == null ? "" : String(c)));
    if (!cells.some(c => c.trim())) return;
    const { phones, emails, name } = readRow(cells);
    if (!phones.length && !emails.length) {
      const header = index === 0 && /name|phone|mobile|e-?mail|whats ?app|number|contact/i.test(cells.join(" "));
      if (!header) unreadable.push(cells.filter(c => c.trim()).join(", "));
      return;
    }
    if (!name && (phones.length > 1 || emails.length > 1)) {
      phones.forEach(phone => contacts.push({ name: "", phone, email: "" }));
      emails.forEach(email => contacts.push({ name: "", phone: "", email }));
      return;
    }
    contacts.push({ name, phone: phones[0] ?? "", email: emails[0] ?? "" });
  });
  return { contacts, unreadable };
};

export const textToRows = (text: string): string[][] =>
  text.split(/\r?\n/).map(line => line.split(/[,;\t|]/));

/** Adds new contacts; one already listed (same number or email) only fills blanks. */
export const mergeContacts = (existing: Contact[], incoming: Contact[]) => {
  const list = existing.map(c => ({ ...c }));
  let added = 0;
  let repeated = 0;
  for (const c of incoming) {
    const found = list.find(x => (c.phone && x.phone === c.phone) || (c.email && x.email === c.email));
    if (found) {
      found.name ||= c.name;
      found.phone ||= c.phone;
      found.email ||= c.email;
      repeated++;
    } else {
      list.push({ ...c });
      added++;
    }
  }
  return { list, added, repeated };
};

export const registeredSets = (users: { phone_number?: string; email?: string }[]) => ({
  phones: new Set(users.map(u => kenyanDigits(u.phone_number) ?? (u.phone_number ?? "").replace(/\D/g, "")).filter(Boolean)),
  emails: new Set(users.map(u => (u.email ?? "").toLowerCase()).filter(Boolean)),
});

export const isRegistered = (c: Contact, sets: ReturnType<typeof registeredSets>) =>
  (!!c.phone && sets.phones.has(c.phone)) || (!!c.email && sets.emails.has(c.email));

export const personalise = (template: string, name: string) =>
  template
    .replace(/\{name\}/gi, name.trim().split(/\s+/)[0] || "there")
    .replace(/\{link\}/gi, SIGNUP_LINK);

export const whatsappUrl = (c: Contact, template: string) =>
  `https://wa.me/${c.phone}?text=${encodeURIComponent(personalise(template, c.name))}`;

/** One email to a batch, hidden from each other in Bcc. */
export const mailtoUrl = (emails: string[], subject: string, body: string) =>
  `mailto:?bcc=${emails.map(encodeURIComponent).join(",")}` +
  `&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(personalise(body, ""))}`;

export const contactsCsv = (contacts: Contact[], registered: (c: Contact) => boolean) =>
  [
    ["Name", "Phone", "Email", "WhatsApp opened", "Email prepared", "Registered", "Do not contact"],
    ...contacts.map(c => [
      c.name,
      c.phone ? `+${c.phone}` : "",
      c.email,
      c.whatsappAt?.slice(0, 10) ?? "",
      c.emailAt?.slice(0, 10) ?? "",
      registered(c) ? "Yes" : "",
      c.optedOut ? "Yes" : "",
    ]),
  ].map(row => row.map(csvCell).join(",")).join("\n");
