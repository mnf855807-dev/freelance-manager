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
  progressBar, totalOf, userName, addressLines
} from "./shell.js";
import { clientCode, numberClients } from "./numbers.js";

const text = {
  en: {
    projectsCount: "Projects",
    totalValue: "Total project value",
    paidLabel: "Paid",
    balance: "Balance remaining",
    clientProjects: "Projects",
    payment: "Payment",
    noClientProjects: "No projects for this client yet",
    noClientProjectsText: "Add one from the Projects page.",
    notFound: "Client not found",
    notFoundText: "This client may have been deleted.",
    statement: "Statement of account",
    statementSub: "Everything billed and paid for this client.",
    download: "Download statement",
    method: "Payment method",
    invoiced: "Invoiced",
    unpaidInvoices: "Unpaid invoices",
    noStatement: "No invoices for this client yet."
  },
  ar: {
    projectsCount: "المشاريع",
    totalValue: "إجمالي قيمة المشاريع",
    paidLabel: "المدفوع",
    balance: "الرصيد المتبقي",
    clientProjects: "المشاريع",
    payment: "الدفع",
    noClientProjects: "لا توجد مشاريع لهذا العميل بعد",
    noClientProjectsText: "أضف مشروعاً من صفحة المشاريع.",
    notFound: "العميل غير موجود",
    notFoundText: "ربما تم حذف هذا العميل.",
    statement: "كشف حساب",
    statementSub: "كل ما تمت فوترته ودفعه لهذا العميل.",
    download: "تحميل كشف الحساب",
    method: "طريقة الدفع",
    invoiced: "تمت فوترته",
    unpaidInvoices: "فواتير غير مدفوعة",
    noStatement: "لا توجد فواتير لهذا العميل بعد."
  }
};
const L = text[lang];

const methodNames = lang === "ar"
  ? { "Cash": "نقداً", "Bank transfer": "تحويل بنكي", "Card": "بطاقة", "STC Pay": "STC Pay", "Apple Pay": "Apple Pay", "Other": "أخرى" }
  : { "Cash": "Cash", "Bank transfer": "Bank transfer", "Card": "Card", "STC Pay": "STC Pay", "Apple Pay": "Apple Pay", "Other": "Other" };

const partialLabel = lang === "ar" ? "جزئي" : "Partial";

let currentUser;
let receipts = [];
let profile = {};

export async function show(user, clientId) {
  currentUser = user;

  const [clients, allProjects, invoices, receiptList, profileSnap] = await Promise.all([
    getList("clients", user),
    getList("projects", user),
    getList("invoices", user),
    getList("receipts", user),
    getDoc(doc(db, "profiles", user.uid)).catch(() => null)
  ]);

  receipts = receiptList;

  if (!location.hash.startsWith("#client/")) return;

  await numberClients(clients);
  profile = profileSnap && profileSnap.exists() ? profileSnap.data() : {};
  const client = clients.find((c) => c.id === clientId);

  if (!client) {
    $("#mainContent").innerHTML = `
      <section class="panel">
        <div class="empty-state">
          <div class="empty-icon">${icon("clients", 20)}</div>
          <strong>${L.notFound}</strong>
          <p>${L.notFoundText}</p>
        </div>
      </section>
    `;
    return;
  }

  const projects = allProjects.filter((p) => p.clientId === clientId);
  projects.sort((a, b) => (a.deadline || "").localeCompare(b.deadline || ""));

  showClient(client, projects, invoices);
}

async function getList(name, user) {
  const snapshot = await getDocs(query(collection(db, name), where("userId", "==", user.uid)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

function sumAmount(list) {
  return list.reduce((total, item) => total + Number(item.amount), 0);
}

function summarize(projects, invoices) {
  const ids = projects.map((p) => p.id);
  const clientInvoices = invoices
    .filter((i) => ids.includes(i.projectId))
    .sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""));

  const totalValue = projects.reduce((total, p) => total + totalOf(p), 0);
  const invoiced = sumAmount(clientInvoices);
  const paidInvoices = sumAmount(clientInvoices.filter((i) => i.status === "Paid"));
  const advances = sumAmount(receipts.filter((r) => ids.includes(r.projectId) && !r.invoiceId));
  const paid = paidInvoices + advances;

  return {
    clientInvoices,
    totalValue,
    invoiced,
    paid,
    unpaid: invoiced - paidInvoices,
    balance: totalValue - paid
  };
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

function paidOf(project, invoices) {
  const fromInvoices = invoices
    .filter((i) => i.projectId === project.id && i.status === "Paid")
    .reduce((total, i) => total + Number(i.amount), 0);
  const advances = receipts
    .filter((r) => r.projectId === project.id && !r.invoiceId)
    .reduce((total, r) => total + Number(r.amount), 0);
  return fromInvoices + advances;
}

function paymentCell(project, invoices) {
  const list = invoices.filter((i) => i.projectId === project.id);
  if (list.length === 0 && paidOf(project, invoices) === 0) return "—";

  const paid = paidOf(project, invoices);
  let label = badge("Unpaid");
  if (paid >= totalOf(project)) {
    label = badge("Paid");
  } else if (paid > 0) {
    label = `<span class="badge partial">${partialLabel}</span>`;
  }

  return label + `<div class="row-main"><small>${moneyText(paid)} / ${moneyText(totalOf(project))}</small></div>`;
}

function showClient(client, projects, invoices) {
  const stats = summarize(projects, invoices);
  const back = lang === "ar" ? "→" : "←";
  const addressText = addressLines(client).join(" · ");
  const subtitle = escapeHtml(client.phone) + " · " + escapeHtml(client.email) + (addressText ? "<br>" + escapeHtml(addressText) : "");

  const projectRows = projects.map((p, i) => `
    <tr>
      <td>
        <div class="table-project">
          <span class="project-symbol ${i % 3 === 1 ? "blue" : i % 3 === 2 ? "amber" : ""}">${icon("link", 15)}</span>
          <div>
            <strong>${escapeHtml(p.title)}</strong>
            ${progressBar(p)}
          </div>
        </div>
      </td>
      <td class="amount">${moneyText(totalOf(p))}</td>
      <td>${dateText(p.deadline)}</td>
      <td>${badge(p.status)}</td>
      <td>${paymentCell(p, invoices)}</td>
    </tr>
  `).join("");

  const projectList = projects.length
    ? `<div class="table-wrap">
         <table class="data-table">
           <thead>
             <tr><th>${t("project")}</th><th>${t("price")}</th><th>${t("deadline")}</th><th>${t("status")}</th><th>${L.payment}</th></tr>
           </thead>
           <tbody>${projectRows}</tbody>
         </table>
       </div>`
    : `<div class="empty-state">
         <div class="empty-icon">${icon("projects", 20)}</div>
         <strong>${L.noClientProjects}</strong>
         <p>${L.noClientProjectsText}</p>
       </div>`;

  const invoiceRows = stats.clientInvoices.map((inv) => {
    const project = projects.find((p) => p.id === inv.projectId);
    return `
      <tr>
        <td><strong>#INV-${escapeHtml(inv.id.slice(0, 4).toUpperCase())}</strong></td>
        <td>${escapeHtml(project ? project.title : inv.projectTitle)}</td>
        <td>${dateText(inv.dueDate)}</td>
        <td>${inv.method ? escapeHtml(methodNames[inv.method] || inv.method) : "—"}</td>
        <td class="amount">${moneyText(inv.amount)}</td>
        <td>${badge(inv.status)}</td>
      </tr>
    `;
  }).join("");

  const statementTable = stats.clientInvoices.length
    ? `<div class="table-wrap">
         <table class="data-table">
           <thead>
             <tr><th>${t("invoice")}</th><th>${t("project")}</th><th>${t("dueDate")}</th><th>${L.method}</th><th>${t("amount")}</th><th>${t("status")}</th></tr>
           </thead>
           <tbody>${invoiceRows}</tbody>
         </table>
       </div>`
    : `<div class="empty-state">
         <div class="empty-icon">${icon("invoices", 20)}</div>
         <strong>${L.noStatement}</strong>
       </div>`;

  $("#mainContent").innerHTML = `
    <p><a class="panel-link" href="#clients">${back} ${t("clients")}</a></p>
    <div class="page-heading">
      <div>
        <div class="eyebrow">${t("clients")} · ${clientCode(client)}</div>
        <h1>${escapeHtml(client.name)}</h1>
        <p dir="auto">${subtitle}</p>
      </div>
      <div class="heading-actions">
        <button class="button primary" id="statementPdf" type="button">${icon("file", 16)} ${L.download}</button>
      </div>
    </div>

    <section class="stats-grid">
      ${statCard(L.projectsCount, number(projects.length), "briefcase", "blue")}
      ${statCard(L.totalValue, money(stats.totalValue), "wallet", "purple")}
      ${statCard(L.paidLabel, money(stats.paid), "check", "green")}
      ${statCard(L.balance, money(stats.balance), "clock", "red")}
    </section>

    <section class="panel">
      <div class="list-tools">
        <h2>${L.clientProjects} <span class="count-pill">${number(projects.length)}</span></h2>
      </div>
      ${projectList}
    </section>

    <section class="panel" style="margin-top:20px">
      <div class="list-tools">
        <h2>${L.statement}</h2>
      </div>
      <p class="form-note" style="padding:0 21px">${L.statementSub}</p>
      ${statementTable}
      <div class="extras" style="padding:16px 21px">
        <div class="extra-total"><span>${L.totalValue}</span><span>${moneyText(stats.totalValue)}</span></div>
        <div class="extra-total"><span>${L.invoiced}</span><span>${moneyText(stats.invoiced)}</span></div>
        <div class="extra-total"><span>${L.paidLabel}</span><span>${moneyText(stats.paid)}</span></div>
        <div class="extra-total"><span>${L.unpaidInvoices}</span><span>${moneyText(stats.unpaid)}</span></div>
        <div class="extra-total"><span>${L.balance}</span><span>${moneyText(stats.balance)}</span></div>
      </div>
    </section>
  `;

  $("#statementPdf").onclick = () => downloadStatement(client, projects, invoices);
}

function localToday() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function cut(value, max) {
  const textValue = String(value || "");
  return textValue.length > max ? textValue.slice(0, max - 3) + "..." : textValue;
}

function downloadStatement(client, projects, invoices) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();
  const stats = summarize(projects, invoices);

  const today = localToday();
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
  pdf.setFontSize(26);
  pdf.text("STATEMENT", titleX, 28);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text("Account statement", 190, 22, { align: "right" });
  pdf.text("Date " + today, 190, 30, { align: "right" });

  // Client / From
  pdf.setTextColor(...gray);
  pdf.setFontSize(9);
  pdf.text("STATEMENT FOR  " + clientCode(client), 20, 62);
  pdf.text("FROM", 120, 62);

  pdf.setTextColor(...dark);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(client.name, 20, 71);
  pdf.text(pdf.splitTextToSize(businessName, 70), 120, 71);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(...gray);
  const clientLines = [client.phone, client.email, addressLines(client).join(", ")].filter(Boolean);
  pdf.text(pdf.splitTextToSize(clientLines.join("\n"), 90), 20, 78);

  const fromLines = [];
  if (profile.businessName && profile.ownerName) fromLines.push(profile.ownerName);
  if (profile.phone) fromLines.push(profile.phone);
  fromLines.push(contactEmail);
  if (profile.address) fromLines.push(...pdf.splitTextToSize(profile.address, 70));
  pdf.text(fromLines, 120, 78);

  // Summary boxes
  const boxes = [
    ["TOTAL VALUE", stats.totalValue.toFixed(2) + " SAR", dark],
    ["PAID", stats.paid.toFixed(2) + " SAR", green],
    ["BALANCE DUE", stats.balance.toFixed(2) + " SAR", stats.balance > 0 ? red : green]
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

  // Projects table
  sectionTitle("PROJECTS");
  headerRow(["PROJECT", "TOTAL", "PAID", "BALANCE"], [22, 130, 160, 188], ["left", "right", "right", "right"]);

  projects.forEach((p) => {
    const paid = paidOf(p, invoices);
    const total = totalOf(p);
    dataRow(
      [cut(p.title, 42), total.toFixed(2), paid.toFixed(2), (total - paid).toFixed(2)],
      [22, 130, 160, 188],
      ["left", "right", "right", "right"]
    );
  });

  // Invoices table
  y += 8;
  sectionTitle("INVOICES");
  headerRow(["DATE", "INVOICE", "PROJECT", "AMOUNT", "STATUS"], [22, 48, 78, 152, 188], ["left", "left", "left", "right", "right"]);

  stats.clientInvoices.forEach((inv) => {
    const project = projects.find((p) => p.id === inv.projectId);
    dataRow(
      [
        inv.dueDate || "-",
        "INV-" + inv.id.slice(0, 4).toUpperCase(),
        cut(project ? project.title : inv.projectTitle, 24),
        Number(inv.amount).toFixed(2),
        inv.status === "Paid" ? "PAID" : "UNPAID"
      ],
      [22, 48, 78, 152, 188],
      ["left", "left", "left", "right", "right"]
    );
  });

  // Balance
  ensure(34);
  y += 6;
  pdf.setFillColor(...purple);
  pdf.roundedRect(125, y, 65, 16, 3, 3, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("BALANCE DUE", 130, y + 10);
  pdf.setFontSize(12);
  pdf.text(stats.balance.toFixed(2) + " SAR", 186, y + 10, { align: "right" });

  // Footer
  pdf.setDrawColor(229, 231, 235);
  pdf.line(20, 272, 190, 272);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...gray);
  pdf.text("Statement generated on " + today + ".", 105, 280, { align: "center" });
  pdf.text(businessName, 105, 286, { align: "center" });

  const safeName = client.name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "client";
  pdf.save("Statement-" + safeName + ".pdf");
}