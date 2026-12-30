import { db } from "./firebase-config.js";
import {
  collection,
  getDocs,
  getDoc,
  doc,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  $, t, lang, icon, escapeHtml, number, money, moneyText, dateText, badge,
  empty, heading, userName, totalOf, progressOf, addressLines, showToast
} from "./shell.js";
import { clientCode, numberClients } from "./numbers.js";
import { buildLedger } from "./ledger.js";
import { openWhatsapp } from "./whatsapp.js";

const text = {
  en: {
    heading: "See the numbers that matter.",
    sub: "Pick a report type, then the client, project or month.",
    type: "Report type",
    typeMonthly: "Monthly summary",
    typeClient: "By client",
    typeProject: "By project",
    month: "Month",
    year: "Year",
    from: "From",
    to: "To",
    download: "Download report",
    invoiced: "Invoiced",
    paid: "Paid",
    unpaid: "Unpaid",
    invoicesCount: "Invoices",
    byClient: "By client",
    byProject: "By project",
    byMethod: "Paid by payment method",
    invoicesList: "Invoices this month",
    receiptsList: "Receipts this month",
    receivedTotal: "Total received",
    client: "Client",
    project: "Project",
    method: "Payment method",
    count: "Invoices",
    noInvoices: "No invoices in this month",
    noInvoicesText: "Pick another month, or add invoices with a due date in this month.",
    none: "Not set",
    pickClient: "Client",
    pickProject: "Project",
    noClients: "No clients yet",
    noClientsText: "Add a client to see this report.",
    noProjects: "No projects yet",
    noProjectsText: "Add a project to see this report.",
    debit: "Debit",
    credit: "Credit",
    balance: "Balance",
    date: "Date",
    ref: "Reference",
    description: "Description",
    opening: "Opening balance",
    totalDebit: "Total debit",
    totalCredit: "Total credit",
    closing: "Closing balance",
    entries: "Entries",
    ledger: "Account ledger",
    ledgerSub: "Debit = invoices issued. Credit = payments received.",
    noLedger: "No entries in this period",
    noLedgerText: "Try a different period.",
    projectInfo: "Project details",
    status: "Status",
    deadline: "Deadline",
    value: "Project value",
    paidSoFar: "Paid so far",
    remaining: "Remaining",
    progress: "Completion",
    receiptNo: "Receipt"
  },
  ar: {
    heading: "اطّلع على الأرقام المهمة.",
    sub: "اختر نوع التقرير، ثم العميل أو المشروع أو الشهر.",
    type: "نوع التقرير",
    typeMonthly: "ملخص شهري",
    typeClient: "حسب العميل",
    typeProject: "حسب المشروع",
    month: "الشهر",
    year: "السنة",
    from: "من",
    to: "إلى",
    download: "تحميل التقرير",
    invoiced: "تمت فوترته",
    paid: "المدفوع",
    unpaid: "غير المدفوع",
    invoicesCount: "الفواتير",
    byClient: "حسب العميل",
    byProject: "حسب المشروع",
    byMethod: "المدفوع حسب طريقة الدفع",
    invoicesList: "فواتير هذا الشهر",
    receiptsList: "سندات القبض هذا الشهر",
    receivedTotal: "إجمالي المستلم",
    client: "العميل",
    project: "المشروع",
    method: "طريقة الدفع",
    count: "الفواتير",
    noInvoices: "لا توجد فواتير في هذا الشهر",
    noInvoicesText: "اختر شهراً آخر، أو أضف فواتير بتاريخ استحقاق في هذا الشهر.",
    none: "غير محدد",
    pickClient: "العميل",
    pickProject: "المشروع",
    noClients: "لا يوجد عملاء بعد",
    noClientsText: "أضف عميلاً لعرض هذا التقرير.",
    noProjects: "لا توجد مشاريع بعد",
    noProjectsText: "أضف مشروعاً لعرض هذا التقرير.",
    debit: "مدين",
    credit: "دائن",
    balance: "الرصيد",
    date: "التاريخ",
    ref: "المرجع",
    description: "البيان",
    opening: "الرصيد الافتتاحي",
    totalDebit: "إجمالي المدين",
    totalCredit: "إجمالي الدائن",
    closing: "الرصيد الختامي",
    entries: "القيود",
    ledger: "كشف الحساب",
    ledgerSub: "مدين = الفواتير الصادرة. دائن = المدفوعات المستلمة.",
    noLedger: "لا توجد قيود في هذه الفترة",
    noLedgerText: "جرّب فترة أخرى.",
    projectInfo: "تفاصيل المشروع",
    status: "الحالة",
    deadline: "الموعد النهائي",
    value: "قيمة المشروع",
    paidSoFar: "المدفوع حتى الآن",
    remaining: "المتبقي",
    progress: "نسبة الإنجاز",
    receiptNo: "السند"
  }
};
const L = text[lang];

const W = lang === "ar"
  ? {
      button: "إرسال واتساب",
      noClient: "يرجى التأكد من وجود عميل لهذا التقرير.",
      allDates: "كل التواريخ",
      message: (name, business, scope, period, debit, credit, balance) =>
        "مرحباً " + name + "،\nهذا كشف حسابكم لدى " + business + scope + ":\nالفترة: " + period + "\nإجمالي المدين: " + debit + "\nإجمالي الدائن: " + credit + "\nالرصيد: " + balance + "\nمرفق ملف الكشف. شكراً لكم."
    }
  : {
      button: "Send on WhatsApp",
      noClient: "Please make sure this report has a client.",
      allDates: "all dates",
      message: (name, business, scope, period, debit, credit, balance) =>
        "Hello " + name + ",\nHere is your account statement from " + business + scope + ":\nPeriod: " + period + "\nTotal debit: " + debit + "\nTotal credit: " + credit + "\nBalance: " + balance + "\nThe statement PDF is attached. Thank you."
    };

const methodNames = lang === "ar"
  ? { "Cash": "نقداً", "Bank transfer": "تحويل بنكي", "Card": "بطاقة", "STC Pay": "STC Pay", "Apple Pay": "Apple Pay", "Other": "أخرى" }
  : { "Cash": "Cash", "Bank transfer": "Bank transfer", "Card": "Card", "STC Pay": "STC Pay", "Apple Pay": "Apple Pay", "Other": "Other" };

const monthNames = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat(t("dateLocale"), { month: "long" }).format(new Date(2026, i, 15))
);

let currentUser;
let clients = [];
let projects = [];
let invoices = [];
let receipts = [];
let profile = {};

let reportType = "monthly";
let selectedClientId = "";
let selectedProjectId = "";
let year;
let month;
let from = "";
let to = "";

export async function show(user) {
  currentUser = user;

  const now = new Date();
  year = now.getFullYear();
  month = now.getMonth() + 1;
  from = "";
  to = "";

  const [clientSnap, projectSnap, invoiceSnap, receiptSnap, profileSnap] = await Promise.all([
    getDocs(query(collection(db, "clients"), where("userId", "==", user.uid))),
    getDocs(query(collection(db, "projects"), where("userId", "==", user.uid))),
    getDocs(query(collection(db, "invoices"), where("userId", "==", user.uid))),
    getDocs(query(collection(db, "receipts"), where("userId", "==", user.uid))),
    getDoc(doc(db, "profiles", user.uid)).catch(() => null)
  ]);

  clients = clientSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  projects = projectSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  invoices = invoiceSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  receipts = receiptSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  profile = profileSnap && profileSnap.exists() ? profileSnap.data() : {};

  await numberClients(clients);
  clients.sort((a, b) => a.name.localeCompare(b.name));
  projects.sort((a, b) => a.title.localeCompare(b.title));

  showPage();
}

function monthKey() {
  return year + "-" + String(month).padStart(2, "0");
}

function sum(list) {
    return list.reduce((total, i) => total + Number(i.amount), 0);
  }
  
  function invTotal(inv) {
    return inv.total != null ? Number(inv.total) : Number(inv.amount);
  }
  
  function sumTotals(list) {
    return list.reduce((total, i) => total + invTotal(i), 0);
  }

function localToday() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function cut(value, max) {
  const textValue = String(value || "");
  return textValue.length > max ? textValue.slice(0, max - 3) + "..." : textValue;
}

function receiptCode(r) {
  return "RV-" + String(r.receiptNo || 0).padStart(4, "0");
}

function projectOfInvoice(inv) {
  return projects.find((p) => p.id === inv.projectId);
}

function clientOf(inv) {
  const project = projectOfInvoice(inv);
  return project ? project.clientName : "—";
}

function projectLabelOf(inv) {
  const project = projectOfInvoice(inv);
  return project ? project.title + " (" + project.clientName + ")" : inv.projectTitle;
}

function group(list, keyOf) {
  const map = {};

  list.forEach((inv) => {
    const key = keyOf(inv);
    if (!map[key]) map[key] = { name: key, count: 0, invoiced: 0, paid: 0 };
    map[key].count += 1;
    map[key].invoiced += invTotal(inv);
    if (inv.status === "Paid") map[key].paid += invTotal(inv);
  });

  return Object.values(map).sort((a, b) => b.invoiced - a.invoiced);
}

function reportData() {
  const list = invoices
    .filter((i) => i.dueDate && i.dueDate.slice(0, 7) === monthKey())
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    const invoiced = sumTotals(list);
    const paid = sumTotals(list.filter((i) => i.status === "Paid"));

  return { list, invoiced, paid, unpaid: invoiced - paid };
}

function paidSoFar(project) {
  const fromInvoices = sum(invoices.filter((i) => i.projectId === project.id && i.status === "Paid"));
  const advances = sum(receipts.filter((r) => r.projectId === project.id && !r.invoiceId));
  return fromInvoices + advances;
}

function ledgerFor(projectList) {
  const full = buildLedger(projectList, invoices, receipts);
  const rows = full.rows.filter((r) => (!from || r.date >= from) && (!to || r.date <= to));
  const before = from ? full.rows.filter((r) => r.date < from) : [];
  const opening = before.length ? before[before.length - 1].balance : 0;
  const closing = rows.length ? rows[rows.length - 1].balance : opening;

  return {
    rows,
    opening,
    closing,
    debit: rows.reduce((total, r) => total + r.debit, 0),
    credit: rows.reduce((total, r) => total + r.credit, 0)
  };
}

function periodText() {
  if (!from && !to) return "All dates";
  return (from || "start") + " to " + (to || localToday());
}

function yearOptions() {
  const years = invoices.filter((i) => i.dueDate).map((i) => Number(i.dueDate.slice(0, 4)));
  years.push(new Date().getFullYear(), year);

  const min = Math.min(...years);
  const max = Math.max(...years);

  let html = "";
  for (let y = max; y >= min; y--) {
    html += `<option value="${y}" ${y === year ? "selected" : ""}>${y}</option>`;
  }
  return html;
}

function statCard(label, value, iconName, color) {
  return `
    <article class="stat-card">
      <div class="stat-top">
        <span class="stat-label">${label}</span>
        <span class="stat-icon ${color}">${icon(iconName, 18)}</span>
      </div>
      <div class="stat-value">${value}</div>
    </article>
  `;
}

function groupTable(title, firstLabel, rows) {
  const body = rows.map((r) => `
    <tr>
      <td><strong>${escapeHtml(r.name)}</strong></td>
      <td>${number(r.count)}</td>
      <td class="amount">${moneyText(r.invoiced)}</td>
      <td class="amount">${moneyText(r.paid)}</td>
      <td class="amount">${moneyText(r.invoiced - r.paid)}</td>
    </tr>
  `).join("");

  return `
    <section class="panel" style="margin-bottom:20px">
      <div class="list-tools"><h2>${title}</h2></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>${firstLabel}</th><th>${L.count}</th><th>${L.invoiced}</th><th>${L.paid}</th><th>${L.unpaid}</th></tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </section>
  `;
}

function methodTable(rows) {
  if (!rows.length) return "";

  const body = rows.map((r) => `
    <tr>
      <td><strong>${escapeHtml(r.name)}</strong></td>
      <td>${number(r.count)}</td>
      <td class="amount">${moneyText(r.paid)}</td>
    </tr>
  `).join("");

  return `
    <section class="panel" style="margin-bottom:20px">
      <div class="list-tools"><h2>${L.byMethod}</h2></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>${L.method}</th><th>${L.count}</th><th>${L.paid}</th></tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </section>
  `;
}

function invoiceTable(list) {
  const body = list.map((inv) => `
    <tr>
      <td><strong>#INV-${escapeHtml(inv.id.slice(0, 4).toUpperCase())}</strong></td>
      <td>${escapeHtml(projectLabelOf(inv))}</td>
      <td>${dateText(inv.dueDate)}</td>
      <td>${inv.method ? escapeHtml(methodNames[inv.method] || inv.method) : "—"}</td>
      <td class="amount">${moneyText(invTotal(inv))}</td>
      <td>${badge(inv.status)}</td>
    </tr>
  `).join("");

  return `
    <section class="panel" style="margin-bottom:20px">
      <div class="list-tools"><h2>${L.invoicesList}</h2></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>${t("invoice")}</th><th>${L.project}</th><th>${t("dueDate")}</th><th>${L.method}</th><th>${t("amount")}</th><th>${t("status")}</th></tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </section>
  `;
}

function receiptTable(list) {
  const body = list.map((r) => `
    <tr>
      <td><strong>${receiptCode(r)}</strong></td>
      <td>${dateText(r.date)}</td>
      <td>${escapeHtml(r.clientName)}</td>
      <td>${escapeHtml(r.projectTitle)}</td>
      <td>${r.method ? escapeHtml(methodNames[r.method] || r.method) : "—"}</td>
      <td class="amount" style="color:#16a34a">${moneyText(r.amount)}</td>
    </tr>
  `).join("");

  return `
    <section class="panel">
      <div class="list-tools"><h2>${L.receiptsList}</h2></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>${L.receiptNo}</th><th>${L.date}</th><th>${L.client}</th><th>${L.project}</th><th>${L.method}</th><th>${L.credit}</th></tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      <div class="extras" style="padding:16px 21px">
        <div class="extra-total"><span>${L.receivedTotal}</span><span>${moneyText(sum(list))}</span></div>
      </div>
    </section>
  `;
}

function dateFields() {
  return `
    <div class="field">
      <label for="ledgerFrom">${L.from}</label>
      <input id="ledgerFrom" type="date" value="${from}">
    </div>
    <div class="field">
      <label for="ledgerTo">${L.to}</label>
      <input id="ledgerTo" type="date" value="${to}">
    </div>
  `;
}

function ledgerCards(ledger) {
  return `
    <section class="stats-grid">
      ${statCard(L.totalDebit, money(ledger.debit), "wallet", "purple")}
      ${statCard(L.totalCredit, money(ledger.credit), "check", "green")}
      ${statCard(L.closing, money(ledger.closing), "clock", "red")}
      ${statCard(L.entries, number(ledger.rows.length), "invoices", "blue")}
    </section>
  `;
}

function ledgerSection(ledger) {
  if (!ledger.rows.length && !from) {
    return `<section class="panel">${empty(L.noLedger, L.noLedgerText, "invoices")}</section>`;
  }

  const openingRow = from
    ? `<tr><td colspan="3"><strong>${L.opening}</strong></td><td></td><td></td><td class="amount"><strong>${moneyText(ledger.opening)}</strong></td></tr>`
    : "";

  const rows = ledger.rows.map((row) => `
    <tr>
      <td>${dateText(row.date)}</td>
      <td><strong>${escapeHtml(row.ref)}</strong></td>
      <td>${escapeHtml(row.description)}</td>
      <td class="amount">${row.debit ? moneyText(row.debit) : "—"}</td>
      <td class="amount" style="color:#16a34a">${row.credit ? moneyText(row.credit) : "—"}</td>
      <td class="amount">${moneyText(row.balance)}</td>
    </tr>
  `).join("");

  return `
    <section class="panel">
      <div class="list-tools"><h2>${L.ledger}</h2></div>
      <p class="form-note" style="padding:0 21px">${L.ledgerSub}</p>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>${L.date}</th><th>${L.ref}</th><th>${L.description}</th><th>${L.debit}</th><th>${L.credit}</th><th>${L.balance}</th></tr>
          </thead>
          <tbody>${openingRow}${rows}</tbody>
        </table>
      </div>
      <div class="extras" style="padding:16px 21px">
        <div class="extra-total"><span>${L.totalDebit}</span><span>${moneyText(ledger.debit)}</span></div>
        <div class="extra-total"><span>${L.totalCredit}</span><span>${moneyText(ledger.credit)}</span></div>
        <div class="extra-total"><span>${L.closing}</span><span>${moneyText(ledger.closing)}</span></div>
      </div>
    </section>
  `;
}

function monthlyView() {
  const data = reportData();
  const paidList = data.list.filter((i) => i.status === "Paid");
  const monthReceipts = receipts
    .filter((r) => r.date && r.date.slice(0, 7) === monthKey())
    .sort((a, b) => a.date.localeCompare(b.date));

  const monthOptions = monthNames
    .map((name, i) => `<option value="${i + 1}" ${i + 1 === month ? "selected" : ""}>${name}</option>`)
    .join("");

  const controls = `
    <div class="field">
      <label for="reportMonth">${L.month}</label>
      <select id="reportMonth">${monthOptions}</select>
    </div>
    <div class="field">
      <label for="reportYear">${L.year}</label>
      <select id="reportYear">${yearOptions()}</select>
    </div>
  `;

  const tables = data.list.length
    ? groupTable(L.byClient, L.client, group(data.list, clientOf)) +
      groupTable(L.byProject, L.project, group(data.list, projectLabelOf)) +
      methodTable(group(paidList, (i) => (i.method ? methodNames[i.method] || i.method : L.none))) +
      invoiceTable(data.list)
    : `<section class="panel" style="margin-bottom:20px">${empty(L.noInvoices, L.noInvoicesText, "invoices")}</section>`;

  const body = `
    <section class="stats-grid">
      ${statCard(L.invoiced, money(data.invoiced), "wallet", "purple")}
      ${statCard(L.paid, money(data.paid), "check", "green")}
      ${statCard(L.unpaid, money(data.unpaid), "clock", "red")}
      ${statCard(L.invoicesCount, number(data.list.length), "invoices", "blue")}
    </section>
    ${tables}
    ${monthReceipts.length ? receiptTable(monthReceipts) : ""}
  `;

  return { controls, body, pdf: () => downloadMonthly(data, monthReceipts) };
}

function clientView() {
  const options = clients
    .map((c) => `<option value="${c.id}" ${c.id === selectedClientId ? "selected" : ""}>${escapeHtml(clientCode(c))} · ${escapeHtml(c.name)}</option>`)
    .join("");

  const controls = `
    <div class="field">
      <label for="clientPick">${L.pickClient}</label>
      <select id="clientPick">${options}</select>
    </div>
    ${dateFields()}
  `;

  const client = clients.find((c) => c.id === selectedClientId);
  if (!client) {
    return {
      controls,
      body: `<section class="panel">${empty(L.noClients, L.noClientsText, "clients")}</section>`,
      pdf: null
    };
  }

  const clientProjects = projects.filter((p) => p.clientId === client.id);
  const ledger = ledgerFor(clientProjects);

  return {
    controls,
    body: ledgerCards(ledger) + ledgerSection(ledger),
    whatsapp: () => sendLedger(client, ledger, null),
    pdf: () => downloadLedger({
      title: "CLIENT REPORT",
      label: "REPORT FOR  " + clientCode(client),
      name: client.name,
      lines: [client.phone, client.email, addressLines(client).join(", ")].filter(Boolean),
      fileName: "Report-client-" + clientCode(client),
      ledger
    })
  };
}

function projectView() {
  const options = projects
    .map((p) => `<option value="${p.id}" ${p.id === selectedProjectId ? "selected" : ""}>${escapeHtml(p.title)} (${escapeHtml(p.clientName)})</option>`)
    .join("");

  const controls = `
    <div class="field">
      <label for="projectPick">${L.pickProject}</label>
      <select id="projectPick">${options}</select>
    </div>
    ${dateFields()}
  `;

  const project = projects.find((p) => p.id === selectedProjectId);
  if (!project) {
    return {
      controls,
      body: `<section class="panel">${empty(L.noProjects, L.noProjectsText, "projects")}</section>`,
      pdf: null
    };
  }

  const ledger = ledgerFor([project]);
  const paid = paidSoFar(project);
  const total = totalOf(project);

  const info = `
    <section class="panel" style="margin-bottom:20px">
      <div class="list-tools"><h2>${L.projectInfo}</h2></div>
      <div class="extras" style="padding:0 21px 16px;border:0;margin:0">
        <div class="extra-total"><span>${L.client}</span><span>${escapeHtml(project.clientName)}</span></div>
        <div class="extra-total"><span>${L.status}</span><span>${badge(project.status)}</span></div>
        <div class="extra-total"><span>${L.deadline}</span><span>${dateText(project.deadline)}</span></div>
        <div class="extra-total"><span>${L.progress}</span><span>${progressOf(project)}%</span></div>
        <div class="extra-total"><span>${L.value}</span><span>${moneyText(total)}</span></div>
        <div class="extra-total"><span>${L.paidSoFar}</span><span>${moneyText(paid)}</span></div>
        <div class="extra-total"><span>${L.remaining}</span><span>${moneyText(total - paid)}</span></div>
      </div>
    </section>
  `;

  return {
    controls,
    body: info + ledgerCards(ledger) + ledgerSection(ledger),
    whatsapp: () => sendLedger(clients.find((c) => c.id === project.clientId), ledger, project),
    pdf: () => downloadLedger({
      title: "PROJECT REPORT",
      label: "REPORT FOR PROJECT",
      name: project.title,
      lines: [
        "Client: " + project.clientName,
        "Status: " + project.status + " - " + progressOf(project) + "% complete",
        "Project value: " + total.toFixed(2) + " SAR   Paid: " + paid.toFixed(2) + " SAR"
      ],
      fileName: "Report-project-" + project.id.slice(0, 6),
      ledger
    })
  };
}

function showPage() {
  if (!location.hash.startsWith("#reports")) return;

  if (!clients.some((c) => c.id === selectedClientId)) selectedClientId = clients[0] ? clients[0].id : "";
  if (!projects.some((p) => p.id === selectedProjectId)) selectedProjectId = projects[0] ? projects[0].id : "";

  const view = reportType === "client" ? clientView() : reportType === "project" ? projectView() : monthlyView();

  const typeOptions = [
    ["monthly", L.typeMonthly],
    ["client", L.typeClient],
    ["project", L.typeProject]
  ]
    .map(([value, label]) => `<option value="${value}" ${value === reportType ? "selected" : ""}>${label}</option>`)
    .join("");

  $("#mainContent").innerHTML = `
    ${heading(L.heading, L.sub)}
    <section class="panel" style="margin-bottom:20px;padding-top:18px">
      <div class="filters">
        <div class="field">
          <label for="reportType">${L.type}</label>
          <select id="reportType">${typeOptions}</select>
        </div>
        ${view.controls}
        <div class="field">
          <label>&nbsp;</label>
          <div class="doc-actions">
            <button class="button primary" id="reportPdf" type="button" ${view.pdf ? "" : "disabled"}>${icon("file", 16)} ${L.download}</button>
            ${view.whatsapp ? `<button class="button" id="reportWhatsapp" type="button">${W.button}</button>` : ""}
          </div>
        </div>
      </div>
    </section>
    ${view.body}
  `;

  bind("reportType", (value) => { reportType = value; });
  bind("reportMonth", (value) => { month = Number(value); });
  bind("reportYear", (value) => { year = Number(value); });
  bind("clientPick", (value) => { selectedClientId = value; });
  bind("projectPick", (value) => { selectedProjectId = value; });
  bind("ledgerFrom", (value) => { from = value; });
  bind("ledgerTo", (value) => { to = value; });

  if (view.pdf) $("#reportPdf").onclick = view.pdf;

  if (view.whatsapp) {
    $("#reportWhatsapp").onclick = () => {
      view.pdf();
      view.whatsapp();
    };
  }
}

function bind(id, setter) {
  const element = document.getElementById(id);
  if (!element) return;

  element.onchange = () => {
    setter(element.value);
    showPage();
  };
}

function sendLedger(client, ledger, project) {
    if (!client) {
      showToast(W.noClient);
      return;
    }
  
    const business = profile.businessName || userName(currentUser);
    const period = from || to ? (from || "...") + " → " + (to || localToday()) : W.allDates;
    const scope = project ? (lang === "ar" ? " (مشروع " + project.title + ")" : " (project " + project.title + ")") : "";
  
    openWhatsapp(
      client.phone,
      W.message(client.name, business, scope, period, moneyText(ledger.debit), moneyText(ledger.credit), moneyText(ledger.closing))
    );
  }
  
  function drawHeader(pdf, title, line1, line2) {
  const purple = [98, 91, 246];

  pdf.setFillColor(...purple);
  pdf.rect(0, 0, 210, 44, "F");

  let titleX = 20;
  if (profile.logo) {
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(20, 7, 30, 30, 3, 3, "F");
    const scale = Math.min(26 / profile.logoWidth, 26 / profile.logoHeight);
    const w = profile.logoWidth * scale;
    const h = profile.logoHeight * scale;
    pdf.addImage(profile.logo, "PNG", 35 - w / 2, 22 - h / 2, w, h);
    titleX = 58;
  }

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(22);
  pdf.text(title, titleX, 28);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text(line1, 190, 22, { align: "right" });
  pdf.text(line2, 190, 30, { align: "right" });
}

function tableTools(pdf, start) {
  const dark = [31, 36, 51];
  const tools = { y: start };

  tools.ensure = (space) => {
    if (tools.y + space > 270) {
      pdf.addPage();
      tools.y = 25;
    }
  };

  tools.sectionTitle = (title) => {
    tools.ensure(30);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(...dark);
    pdf.text(title, 20, tools.y);
    tools.y += 6;
  };

  tools.headerRow = (labels, xs, aligns) => {
    pdf.setFillColor(...dark);
    pdf.rect(20, tools.y, 170, 9, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    labels.forEach((label, i) => pdf.text(label, xs[i], tools.y + 6, { align: aligns[i] }));
    tools.y += 9;
  };

  tools.dataRow = (values, xs, aligns, bold) => {
    tools.ensure(10);
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(...dark);
    values.forEach((value, i) => pdf.text(String(value), xs[i], tools.y + 6, { align: aligns[i] }));
    pdf.setDrawColor(229, 231, 235);
    pdf.line(20, tools.y + 9, 190, tools.y + 9);
    tools.y += 10;
  };

  return tools;
}

function drawFooter(pdf, note) {
  const gray = [120, 128, 145];
  const businessName = profile.businessName || userName(currentUser);

  pdf.setDrawColor(229, 231, 235);
  pdf.line(20, 272, 190, 272);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...gray);
  pdf.text(note, 105, 280, { align: "center" });
  pdf.text(businessName, 105, 286, { align: "center" });
}

function drawBusiness(pdf) {
  const gray = [120, 128, 145];
  const dark = [31, 36, 51];
  const businessName = profile.businessName || userName(currentUser);
  const contactEmail = profile.email || currentUser.email;

  pdf.setTextColor(...gray);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text("FROM", 120, 62);

  pdf.setTextColor(...dark);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(pdf.splitTextToSize(businessName, 70), 120, 71);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(...gray);

  const fromLines = [];
  if (profile.businessName && profile.ownerName) fromLines.push(profile.ownerName);
  if (profile.phone) fromLines.push(profile.phone);
  fromLines.push(contactEmail);
  if (profile.address) fromLines.push(...pdf.splitTextToSize(profile.address, 70));
  pdf.text(fromLines, 120, 78);
}

function drawBoxes(pdf, boxes) {
  const gray = [120, 128, 145];

  boxes.forEach((box, i) => {
    const x = 20 + i * 59;
    pdf.setFillColor(243, 244, 248);
    pdf.roundedRect(x, 96, 52, 22, 3, 3, "F");
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(...gray);
    pdf.text(box[0], x + 5, 104);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(...box[2]);
    pdf.text(box[1], x + 5, 112);
  });
}

function downloadLedger(report) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();

  const today = localToday();
  const ledger = report.ledger;

  const purple = [98, 91, 246];
  const dark = [31, 36, 51];
  const gray = [120, 128, 145];
  const green = [22, 163, 74];
  const red = [220, 38, 38];

  drawHeader(pdf, report.title, "Period: " + periodText(), "Generated " + today);

  pdf.setTextColor(...gray);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(report.label, 20, 62);

  pdf.setTextColor(...dark);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(pdf.splitTextToSize(report.name, 90), 20, 71);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(...gray);
  pdf.text(pdf.splitTextToSize(report.lines.join("\n"), 90), 20, 78);

  drawBusiness(pdf);

  drawBoxes(pdf, [
    ["TOTAL DEBIT", ledger.debit.toFixed(2) + " SAR", dark],
    ["TOTAL CREDIT", ledger.credit.toFixed(2) + " SAR", green],
    ["CLOSING BALANCE", ledger.closing.toFixed(2) + " SAR", ledger.closing > 0 ? red : green]
  ]);

  const tools = tableTools(pdf, 134);
  const xs = [22, 46, 70, 132, 160, 188];
  const aligns = ["left", "left", "left", "right", "right", "right"];

  tools.sectionTitle("ACCOUNT LEDGER");
  tools.headerRow(["DATE", "REF", "DESCRIPTION", "DEBIT", "CREDIT", "BALANCE"], xs, aligns);

  if (from) {
    tools.dataRow(["", "", "Opening balance", "", "", ledger.opening.toFixed(2)], xs, aligns, true);
  }

  if (!ledger.rows.length) {
    tools.dataRow(["", "", "No entries in this period", "", "", ""], xs, aligns);
  }

  ledger.rows.forEach((row) => {
    tools.dataRow(
      [
        row.date || "-",
        row.ref,
        cut(row.description, 24),
        row.debit ? row.debit.toFixed(2) : "",
        row.credit ? row.credit.toFixed(2) : "",
        row.balance.toFixed(2)
      ],
      xs,
      aligns
    );
  });

  tools.ensure(12);
  tools.dataRow(["", "", "TOTAL", ledger.debit.toFixed(2), ledger.credit.toFixed(2), ledger.closing.toFixed(2)], xs, aligns, true);

  tools.ensure(34);
  tools.y += 6;
  pdf.setFillColor(...purple);
  pdf.roundedRect(125, tools.y, 65, 16, 3, 3, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("CLOSING BALANCE", 130, tools.y + 10);
  pdf.setFontSize(12);
  pdf.text(ledger.closing.toFixed(2) + " SAR", 186, tools.y + 10, { align: "right" });

  drawFooter(pdf, "Debit = invoices issued. Credit = payments received. Generated on " + today + ".");

  const safeName = String(report.fileName).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
  pdf.save(safeName + ".pdf");
}

function downloadMonthly(data, monthReceipts) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();

  const today = localToday();
  const period = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
  const businessName = profile.businessName || userName(currentUser);
  const contactEmail = profile.email || currentUser.email;

  const dark = [31, 36, 51];
  const gray = [120, 128, 145];
  const green = [22, 163, 74];
  const red = [220, 38, 38];

  drawHeader(pdf, "MONTHLY REPORT", period, "Generated " + today);

  pdf.setTextColor(...gray);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text("PREPARED BY", 20, 62);
  pdf.text("PERIOD", 120, 62);

  pdf.setTextColor(...dark);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(pdf.splitTextToSize(businessName, 90), 20, 71);
  pdf.text(period, 120, 71);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(...gray);

  const fromLines = [];
  if (profile.businessName && profile.ownerName) fromLines.push(profile.ownerName);
  if (profile.phone) fromLines.push(profile.phone);
  fromLines.push(contactEmail);
  pdf.text(fromLines, 20, 78);
  pdf.text(data.list.length + " invoice" + (data.list.length === 1 ? "" : "s") + " due this month", 120, 78);

  drawBoxes(pdf, [
    ["INVOICED", data.invoiced.toFixed(2) + " SAR", dark],
    ["PAID", data.paid.toFixed(2) + " SAR", green],
    ["UNPAID", data.unpaid.toFixed(2) + " SAR", data.unpaid > 0 ? red : green]
  ]);

  const tools = tableTools(pdf, 134);

  if (!data.list.length) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.setTextColor(...gray);
    pdf.text("No invoices have a due date in this month.", 20, tools.y);
    tools.y += 12;
  } else {
    const cx = [22, 98, 130, 160, 188];
    const ca = ["left", "right", "right", "right", "right"];
    tools.sectionTitle("BY CLIENT");
    tools.headerRow(["CLIENT", "INVOICES", "INVOICED", "PAID", "UNPAID"], cx, ca);
    group(data.list, clientOf).forEach((r) => {
      tools.dataRow([cut(r.name, 30), r.count, r.invoiced.toFixed(2), r.paid.toFixed(2), (r.invoiced - r.paid).toFixed(2)], cx, ca);
    });

    const ix = [22, 48, 76, 152, 188];
    const ia = ["left", "left", "left", "right", "right"];
    tools.y += 8;
    tools.sectionTitle("INVOICES");
    tools.headerRow(["DUE DATE", "INVOICE", "PROJECT", "AMOUNT", "STATUS"], ix, ia);
    data.list.forEach((inv) => {
      const project = projectOfInvoice(inv);
      tools.dataRow(
        [
          inv.dueDate,
          "INV-" + inv.id.slice(0, 4).toUpperCase(),
          cut(project ? project.title : inv.projectTitle, 26),
          invTotal(inv).toFixed(2),
          inv.status === "Paid" ? "PAID" : "UNPAID"
        ],
        ix,
        ia
      );
    });

    const paidList = data.list.filter((i) => i.status === "Paid");
    if (paidList.length) {
      const mx = [22, 130, 188];
      const ma = ["left", "right", "right"];
      tools.y += 8;
      tools.sectionTitle("PAID BY PAYMENT METHOD");
      tools.headerRow(["METHOD", "INVOICES", "AMOUNT"], mx, ma);
      group(paidList, (i) => i.method || "Not set").forEach((r) => {
        tools.dataRow([r.name, r.count, r.paid.toFixed(2)], mx, ma);
      });
    }
  }

  if (monthReceipts.length) {
    const rx = [22, 50, 96, 160, 188];
    const ra = ["left", "left", "left", "left", "right"];
    tools.y += 8;
    tools.sectionTitle("RECEIPTS THIS MONTH");
    tools.headerRow(["RECEIPT", "DATE", "CLIENT", "METHOD", "CREDIT"], rx, ra);
    monthReceipts.forEach((r) => {
      tools.dataRow(
        [receiptCode(r), r.date, cut(r.clientName, 28), cut(r.method || "-", 14), Number(r.amount).toFixed(2)],
        rx,
        ra
      );
    });
    tools.dataRow(["", "", "", "TOTAL", sum(monthReceipts).toFixed(2)], rx, ra, true);
  }

  drawFooter(pdf, "Report for " + period + ", generated on " + today + ".");

  pdf.save("Report-" + monthKey() + ".pdf");
}