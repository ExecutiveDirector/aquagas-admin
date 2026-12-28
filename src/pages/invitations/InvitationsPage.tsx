import React, { useEffect, useMemo, useState } from "react";
import { Ban, Copy, Download, Mail, MessageCircle, Trash2, Upload, UserCheck } from "lucide-react";
import toast from "react-hot-toast";
import Papa from "papaparse";
import readXlsxFile from "read-excel-file/browser";

import { listUsers } from "../../services/userService";
import { downloadFile } from "../users/components/ExportButton";
import { formatPhone } from "../users/userUtils";
import {
  type Contact, EMAIL_BATCH, SIGNUP_LINK, contactKey, contactsCsv, isRegistered, mailtoUrl,
  mergeContacts, parseRows, registeredSets, textToRows, whatsappUrl,
} from "./inviteUtils";

const STORE = "aquagas-invitations";

const DEFAULTS = {
  whatsapp:
    "Hello {name}! You're invited to join AquaGas, cooking gas delivered in Nairobi.\n\nRegister here: {link}\n\nHave your phone and email ready for the verification codes.\n\nReply STOP if you'd rather not get messages from us.",
  subject: "You're invited to join AquaGas",
  body:
    "Hello,\n\nWe'd like to invite you to AquaGas, a simple way to order cooking gas for delivery in Nairobi.\n\nRegister here:\n{link}\n\nPlease have your phone and email nearby, as we send verification codes to confirm your account.\n\nIf you would rather not hear from us, just reply to this email.\n\nThank you,\nAquaGas",
};

type Show = "all" | "todo" | "registered";

const load = (): { contacts: Contact[]; templates: typeof DEFAULTS } => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || "{}");
    return { contacts: saved.contacts ?? [], templates: { ...DEFAULTS, ...saved.templates } };
  } catch {
    return { contacts: [], templates: DEFAULTS };
  }
};

const card = "rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 sm:p-5";
const field = "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300";
const button = "inline-flex items-center justify-center gap-2 h-10 px-3.5 rounded-xl text-[13px] font-semibold transition disabled:opacity-40";
const plain = `${button} bg-white border border-slate-200 text-slate-700 hover:bg-slate-50`;

const InvitationsPage: React.FC = () => {
  const [contacts, setContacts] = useState<Contact[]>(() => load().contacts);
  const [templates, setTemplates] = useState(() => load().templates);
  const [pasted, setPasted] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [show, setShow] = useState<Show>("all");
  const [sets, setSets] = useState<ReturnType<typeof registeredSets> | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ contacts, templates }));
    } catch {
      toast.error("This browser could not save the list. Export it before leaving.");
    }
  }, [contacts, templates]);

  useEffect(() => {
    listUsers()
      .then(res => setSets(registeredSets(res.data || [])))
      .catch(() => setCheckFailed(true));
  }, []);

  const registered = (c: Contact) => !!sets && isRegistered(c, sets);
  const contactable = contacts.filter(c => !c.optedOut && !registered(c));
  const whatsappQueue = contactable.filter(c => c.phone && !c.whatsappAt);
  const emailQueue = contactable.filter(c => c.email && !c.emailAt);
  const batch = emailQueue.slice(0, EMAIL_BATCH);
  const joined = contacts.filter(registered).length;

  const shown = useMemo(
    () =>
      contacts.filter(c => {
        if (show === "registered") return !!sets && isRegistered(c, sets);
        if (show === "todo") {
          return !c.optedOut && !(sets && isRegistered(c, sets)) && !c.whatsappAt && !c.emailAt;
        }
        return true;
      }),
    [contacts, show, sets],
  );

  const addRows = (rows: unknown[][]) => {
    const { contacts: found, unreadable } = parseRows(rows);
    const { list, added, repeated } = mergeContacts(contacts, found);
    setContacts(list);
    setSkipped(unreadable);
    if (added) toast.success(`${added} added${repeated ? `, ${repeated} already on the list` : ""}`);
    else toast(repeated ? "All of those are already on the list" : "No phone numbers or emails found");
  };

  const importFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (/\.xlsx$/i.test(file.name)) {
        const sheets: any[] = await readXlsxFile(file);
        addRows(sheets.flatMap(sheet => sheet.data));
      } else {
        addRows(Papa.parse<string[]>(await file.text()).data);
      }
    } catch {
      toast.error("Could not read that file. Use .csv, .txt or .xlsx.");
    } finally {
      input.value = "";
    }
  };

  const update = (key: string, patch: Partial<Contact>) =>
    setContacts(list => list.map(c => (contactKey(c) === key ? { ...c, ...patch } : c)));

  const openWhatsapp = (c: Contact) => {
    window.open(whatsappUrl(c, templates.whatsapp), "_blank", "noopener,noreferrer");
    update(contactKey(c), { whatsappAt: new Date().toISOString() });
  };

  const markEmailed = () => {
    const keys = new Set(batch.map(contactKey));
    const now = new Date().toISOString();
    setContacts(list => list.map(c => (keys.has(contactKey(c)) ? { ...c, emailAt: now } : c)));
  };

  const emailBatch = () => {
    window.location.href = mailtoUrl(batch.map(c => c.email), templates.subject, templates.body);
    markEmailed();
  };

  const copyBatch = async () => {
    try {
      await navigator.clipboard.writeText(batch.map(c => c.email).join(", "));
      markEmailed();
      toast.success(`${batch.length} addresses copied. Paste them into Bcc.`);
    } catch {
      toast.error("Could not copy. Use Export instead.");
    }
  };

  const stats = [
    ["On the list", contacts.length],
    ["WhatsApp to send", whatsappQueue.length],
    ["Emails to send", emailQueue.length],
    ["Registered", sets ? joined : "—"],
  ] as const;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Invitations</h2>
        <p className="text-[13px] text-slate-500 mt-1">
          Import numbers and emails, then invite people to register at{" "}
          <a href={SIGNUP_LINK} target="_blank" rel="noopener noreferrer" className="text-indigo-600 break-all">{SIGNUP_LINK}</a>
        </p>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {stats.map(([label, value]) => (
          <div key={label} className={card}>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
            <p className="text-[28px] font-black text-slate-900 leading-tight">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className={`${card} space-y-3`}>
          <h3 className="text-[15px] font-bold text-slate-900">1. Add contacts</h3>
          <textarea
            rows={6}
            value={pasted}
            onChange={e => setPasted(e.target.value)}
            aria-label="Paste contacts"
            placeholder={"One person per line, for example:\nJane, 0712 345 678, jane@example.com\n0722 000 111\njohn@example.com"}
            className={field}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!pasted.trim()}
              onClick={() => { addRows(textToRows(pasted)); setPasted(""); }}
              className={`${button} bg-indigo-600 text-white hover:bg-indigo-700`}
            >
              Add to list
            </button>
            <label className={`${plain} cursor-pointer`}>
              <Upload className="w-4 h-4" /> Import file
              <input type="file" accept=".csv,.txt,.xlsx" onChange={importFile} className="sr-only" />
            </label>
          </div>
          <p className="text-[12px] text-slate-400">CSV, text or Excel (.xlsx). Repeats are merged. The list is saved in this browser only.</p>
          {skipped.length > 0 && (
            <details className="text-[12px] text-amber-700">
              <summary className="cursor-pointer">{skipped.length} lines had no usable number or email</summary>
              <ul className="mt-1 max-h-32 overflow-y-auto">{skipped.map((line, i) => <li key={i} className="truncate">{line}</li>)}</ul>
            </details>
          )}
        </div>

        <div className={`${card} space-y-3`}>
          <h3 className="text-[15px] font-bold text-slate-900">2. Your message</h3>
          <label className="block text-[12px] font-semibold text-slate-600">
            WhatsApp
            <textarea rows={5} value={templates.whatsapp} onChange={e => setTemplates({ ...templates, whatsapp: e.target.value })} className={`${field} mt-1 font-normal`} />
          </label>
          <label className="block text-[12px] font-semibold text-slate-600">
            Email subject
            <input value={templates.subject} onChange={e => setTemplates({ ...templates, subject: e.target.value })} className={`${field} mt-1 font-normal`} />
          </label>
          <label className="block text-[12px] font-semibold text-slate-600">
            Email message
            <textarea rows={5} value={templates.body} onChange={e => setTemplates({ ...templates, body: e.target.value })} className={`${field} mt-1 font-normal`} />
          </label>
          <p className="text-[12px] text-slate-400">
            {"{link}"} becomes the sign-up address. {"{name}"} becomes the first name on WhatsApp.
          </p>
          <button type="button" onClick={() => setTemplates(DEFAULTS)} className="text-[12px] font-medium text-indigo-600">Reset message</button>
        </div>
      </div>

      <div className={`${card} space-y-3`}>
        <h3 className="text-[15px] font-bold text-slate-900">3. Send</h3>
        <label className="flex items-start gap-2 text-[13px] text-slate-700">
          <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-0.5 w-4 h-4 accent-indigo-600" />
          These people agreed to be contacted by AquaGas.
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!consent || !whatsappQueue.length} onClick={() => openWhatsapp(whatsappQueue[0])} className={`${button} bg-emerald-600 text-white hover:bg-emerald-700`}>
            <MessageCircle className="w-4 h-4" /> Next WhatsApp ({whatsappQueue.length})
          </button>
          <button type="button" disabled={!consent || !batch.length} onClick={emailBatch} className={`${button} bg-indigo-600 text-white hover:bg-indigo-700`}>
            <Mail className="w-4 h-4" /> Email next {batch.length}
          </button>
          <button type="button" disabled={!consent || !batch.length} onClick={copyBatch} className={plain}>
            <Copy className="w-4 h-4" /> Copy next {batch.length} emails
          </button>
        </div>
        <p className="text-[12px] text-slate-400">
          Nothing is sent automatically. WhatsApp and your email app open with the message ready, and you press send.
        </p>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-2">
          <select aria-label="Show" value={show} onChange={e => setShow(e.target.value as Show)} className={`${field} !w-auto`}>
            <option value="all">Everyone ({contacts.length})</option>
            <option value="todo">Not invited yet</option>
            <option value="registered">Registered</option>
          </select>
          {checkFailed && <span className="text-[12px] text-amber-700">Could not check who is already registered.</span>}
          <span className="flex-1" />
          <button type="button" disabled={!contacts.length} onClick={() => downloadFile("\uFEFF" + contactsCsv(contacts, registered), "aquagas_invitations.csv", "text/csv")} className={plain}>
            <Download className="w-4 h-4" /> Export
          </button>
          <button
            type="button"
            disabled={!contacts.length}
            onClick={() => { if (window.confirm("Remove every contact from this list?")) { setContacts([]); setSkipped([]); } }}
            className={`${plain} !text-rose-600`}
          >
            <Trash2 className="w-4 h-4" /> Clear list
          </button>
        </div>

        {shown.length === 0 ? (
          <p className="px-5 py-12 text-center text-[13px] text-slate-400">
            {contacts.length ? "Nobody in this view." : "No contacts yet. Paste or import some above."}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 border-t border-slate-100 max-h-[560px] overflow-y-auto">
            {shown.map(c => {
              const key = contactKey(c);
              const isIn = registered(c);
              const blocked = !consent || c.optedOut || isIn;
              return (
                <li key={key} className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="flex-1 min-w-[200px]">
                    <p className="text-[13.5px] font-semibold text-slate-800">{c.name || "No name"}</p>
                    <p className="text-[12px] text-slate-500 break-all">
                      {[c.phone && formatPhone(`+${c.phone}`), c.email].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    {isIn && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700"><UserCheck className="w-3 h-3" /> Registered</span>}
                    {c.whatsappAt && <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">WhatsApp opened</span>}
                    {c.emailAt && <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Email prepared</span>}
                    {c.optedOut && <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">Do not contact</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label={`WhatsApp ${c.name || key}`} title="Open WhatsApp" disabled={blocked || !c.phone} onClick={() => openWhatsapp(c)} className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 disabled:opacity-25">
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    <button type="button" aria-label={`Do not contact ${c.name || key}`} title={c.optedOut ? "Allow contact again" : "Do not contact"} onClick={() => update(key, { optedOut: !c.optedOut })} className={`p-2 rounded-lg hover:bg-slate-100 ${c.optedOut ? "text-rose-600" : "text-slate-400"}`}>
                      <Ban className="w-4 h-4" />
                    </button>
                    <button type="button" aria-label={`Remove ${c.name || key}`} title="Remove" onClick={() => setContacts(list => list.filter(x => contactKey(x) !== key))} className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export default InvitationsPage;
