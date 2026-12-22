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
  empty, heading, userName
} from "./shell.js";

const text = {
  en: {
    heading: "See the whole month at a glance.",
    sub: "Invoices grouped by their due month.",
    month: "Month",
    year: "Year",
    download: "Download report",
    invoiced: "Invoiced",
    paid: "Paid",
    unpaid: "Unpaid",
    invoicesCount: "Invoices",
    byClient: "By client",
    byProject: "By project",
    byMethod: "Paid by payment method",
    invoicesList: "Invoices this month",
    client: "Client",
    project: "Project",
    method: "Payment method",
    count: "Invoices",
    noInvoices: "No invoices in this month",
    noInvoicesText: "Pick another month, or add invoices with a due date in this month.",
    none: "Not set"
  },
  ar: {
    heading: "نظرة على الشهر كاملاً.",
    sub: "الفواتير مجمّعة حسب شهر الاستحقاق.",
    month: "الشهر",
    year: "السنة",
    download: "تحميل التقرير",
    invoiced: "تمت فوترته",
    paid: "المدفوع",
    unpaid: "غير المدفوع",
    invoicesCount: "الفواتير",
    byClient: "حسب العميل",
    byProject: "حسب المشروع",
    byMethod: "المدفوع حسب طريقة الدفع",
    invoicesList: "فواتير هذا الشهر",
    client: "العميل",
    project: "المشروع",
    method: "طريقة الدفع",
    count: "الفواتير",
    noInvoices: "لا توجد فواتير في هذا الشهر",
    noInvoicesText: "اختر شهراً آخر، أو أضف فواتير بتاريخ استحقاق في هذا الشهر.",
    none: "غير محدد"
  }
};
const L = text[lang];

const methodNames = lang === "ar"
  ? { "Cash": "نقداً", "Bank transfer": "تحويل بنكي", "Card": "بطاقة", "STC Pay": "STC Pay", "Apple Pay": "Apple Pay", "Other": "أخرى" }
  : { "Cash": "Cash", "Bank transfer": "Bank transfer", "Card": "Card", "STC Pay": "STC Pay", "Apple Pay": "Apple Pay", "Other": "Other" };

const monthNames = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat(t("dateLocale"), { month: "long" }).format(new Date(2026, i, 15))
);

let currentUser;
let invoices = [];
let projects = [];
let profile = {};
let year;
let month;

export async function show(user) {
  currentUser = user;

  const now = new Date();
  year = now.getFullYear();
  month = now.getMonth() + 1;

  const [invoiceSnap, projectSnap, profileSnap] = await Promise.all([
    getDocs(query(collection(db, "invoices"), where("userId", "==", user.uid))),
    getDocs(query(collection(db, "projects"), where("userId", "==", user.uid))),
    getDoc(doc(db, "profiles", user.uid)).catch(() => null)
  ]);

  invoices = invoiceSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  projects = projectSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  profile = profileSnap && profileSnap.exists() ? profileSnap.data() : {};

  showPage();
}

function monthKey() {
  return year + "-" + String(month).padStart(2, "0");
}

function sum(list) {
  return list.reduce((total, i) => total + Number(i.amount), 0);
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
    map[key].invoiced += Number(inv.amount);
    if (inv.status === "Paid") map[key].paid += Number(inv.amount);
  });

  return Object.values(map).sort((a, b) => b.invoiced - a.invoiced);
}

function reportData() {
  const list = invoices
    .filter((i) => i.dueDate && i.dueDate.slice(0, 7) === monthKey())
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const invoiced = sum(list);
  const paid = sum(list.filter((i) => i.status === "Paid"));

  return { list, invoiced, paid, unpaid: invoiced - paid };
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
      <td class="amount">${moneyText(inv.amount)}</td>
      <td>${badge(inv.status)}</td>
    </tr>
  `).join("");

  return `
    <section class="panel">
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

function showPage() {
  if (!location.hash.startsWith("#reports")) return;

  const data = reportData();
  const paidList = data.list.filter((i) => i.status === "Paid");

  const monthOptions = monthNames
    .map((name, i) => `<option value="${i + 1}" ${i + 1 === month ? "selected" : ""}>${name}</option>`)
    .join("");

  const tables = data.list.length
    ? groupTable(L.byClient, L.client, group(data.list, clientOf)) +
      groupTable(L.byProject, L.project, group(data.list, projectLabelOf)) +
      methodTable(group(paidList, (i) => (i.method ? methodNames[i.method] || i.method : L.none))) +
      invoiceTable(data.list)
    : `<section class="panel">${empty(L.noInvoices, L.noInvoicesText, "invoices")}</section>`;

  $("#mainContent").innerHTML = `
    ${heading(L.heading, L.sub)}
    <section class="panel" style="margin-bottom:20px;padding-top:18px">
      <div class="filters">
        <div class="field">
          <label for="reportMonth">${L.month}</label>
          <select id="reportMonth">${monthOptions}</select>
        </div>
        <div class="field">
          <label for="reportYear">${L.year}</label>
          <select id="reportYear">${yearOptions()}</select>
        </div>
        <div class="field">
          <label>&nbsp;</label>
          <button class="button primary" id="reportPdf" type="button">${icon("file", 16)} ${L.download}</button>
        </div>
      </div>
    </section>

    <section class="stats-grid">
      ${statCard(L.invoiced, money(data.invoiced), "wallet", "purple")}
      ${statCard(L.paid, money(data.paid), "check", "green")}
      ${statCard(L.unpaid, money(data.unpaid), "clock", "red")}
      ${statCard(L.invoicesCount, number(data.list.length), "invoices", "blue")}
    </section>

    ${tables}
  `;

  $("#reportMonth").onchange = () => {
    month = Number($("#reportMonth").value);
    showPage();
  };

  $("#reportYear").onchange = () => {
    year = Number($("#reportYear").value);
    showPage();
  };

  $("#reportPdf").onclick = () => downloadReport(data);
}

function localToday() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function cut(value, max) {
  const textValue = String(value || "");
  return textValue.length > max ? textValue.slice(0, max - 3) + "..." : textValue;
}

function downloadReport(data) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();

  const today = localToday();
  const period = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
  const businessName = profile.businessName || userName(currentUser);
  const contactEmail = profile.email || currentUser.email;

  const purple = [98, 91, 246];
  const dark = [31, 36, 51];
  const gray = [120, 128, 145];
  const green = [22, 163, 74];
  const red = [220, 38, 38];

  // Header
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
  pdf.text("MONTHLY REPORT", titleX, 28);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text(period, 190, 22, { align: "right" });
  pdf.text("Generated " + today, 190, 30, { align: "right" });

  // Prepared by / Period
  pdf.setTextColor(...gray);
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

  // Summary boxes
  const boxes = [
    ["INVOICED", data.invoiced.toFixed(2) + " SAR", dark],
    ["PAID", data.paid.toFixed(2) + " SAR", green],
    ["UNPAID", data.unpaid.toFixed(2) + " SAR", data.unpaid > 0 ? red : green]
  ];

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

  let y = 134;

  function ensure(space) {
    if (y + space > 270) {
      pdf.addPage();
      y = 25;
    }
  }

  function sectionTitle(title) {
    ensure(30);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(...dark);
    pdf.text(title, 20, y);
    y += 6;
  }

  function headerRow(labels, xs, aligns) {
    pdf.setFillColor(...dark);
    pdf.rect(20, y, 170, 9, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    labels.forEach((label, i) => pdf.text(label, xs[i], y + 6, { align: aligns[i] }));
    y += 9;
  }

  function dataRow(values, xs, aligns) {
    ensure(10);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(...dark);
    values.forEach((value, i) => pdf.text(String(value), xs[i], y + 6, { align: aligns[i] }));
    pdf.setDrawColor(229, 231, 235);
    pdf.line(20, y + 9, 190, y + 9);
    y += 10;
  }

  if (!data.list.length) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.setTextColor(...gray);
    pdf.text("No invoices have a due date in this month.", 20, y);
  } else {
    // By client
    const cx = [22, 98, 130, 160, 188];
    const ca = ["left", "right", "right", "right", "right"];
    sectionTitle("BY CLIENT");
    headerRow(["CLIENT", "INVOICES", "INVOICED", "PAID", "UNPAID"], cx, ca);
    group(data.list, clientOf).forEach((r) => {
      dataRow([cut(r.name, 30), r.count, r.invoiced.toFixed(2), r.paid.toFixed(2), (r.invoiced - r.paid).toFixed(2)], cx, ca);
    });

    // Invoices
    const ix = [22, 48, 76, 152, 188];
    const ia = ["left", "left", "left", "right", "right"];
    y += 8;
    sectionTitle("INVOICES");
    headerRow(["DUE DATE", "INVOICE", "PROJECT", "AMOUNT", "STATUS"], ix, ia);
    data.list.forEach((inv) => {
      const project = projectOfInvoice(inv);
      dataRow(
        [
          inv.dueDate,
          "INV-" + inv.id.slice(0, 4).toUpperCase(),
          cut(project ? project.title : inv.projectTitle, 26),
          Number(inv.amount).toFixed(2),
          inv.status === "Paid" ? "PAID" : "UNPAID"
        ],
        ix,
        ia
      );
    });

    // Payment methods
    const paidList = data.list.filter((i) => i.status === "Paid");
    if (paidList.length) {
      const mx = [22, 130, 188];
      const ma = ["left", "right", "right"];
      y += 8;
      sectionTitle("PAID BY PAYMENT METHOD");
      headerRow(["METHOD", "INVOICES", "AMOUNT"], mx, ma);
      group(paidList, (i) => i.method || "Not set").forEach((r) => {
        dataRow([r.name, r.count, r.paid.toFixed(2)], mx, ma);
      });
    }
  }

  // Footer
  pdf.setDrawColor(229, 231, 235);
  pdf.line(20, 272, 190, 272);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...gray);
  pdf.text("Report for " + period + ", generated on " + today + ".", 105, 280, { align: "center" });
  pdf.text(businessName, 105, 286, { align: "center" });

  pdf.save("Report-" + monthKey() + ".pdf");
}