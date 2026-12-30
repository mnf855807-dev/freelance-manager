import { db } from "./firebase-config.js";
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  deleteDoc,
  updateDoc,
  doc,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  $, t, lang, icon, escapeHtml, number, moneyText, dateText, badge, empty,
  heading, showToast, userName, totalOf, addressLines
} from "./shell.js";
import { openWhatsapp } from "./whatsapp.js";

const text = {
  en: {
    over: (remaining) => "This is more than the project price. Only " + remaining + " remaining on this project.",
    full: "This project is already fully invoiced.",
    method: "Payment method",
    methods: { "Cash": "Cash", "Bank transfer": "Bank transfer", "Card": "Card", "STC Pay": "STC Pay", "Apple Pay": "Apple Pay", "Other": "Other" },
    invoiceNumber: "Invoice number",
    auto: "Automatic",
    date: "Date",
    type: "Type",
    credit: "Credit",
    cash: "Cash",
    client: "Client",
    projectDetails: "Project details",
    projectName: "Project name",
    description: "Description",
    descPlaceholder: "e.g. Design and development",
    amount: "Amount (SAR)",
    subtotal: "Amount",
    taxRate: "Tax (%)",
    tax: "Tax",
    total: "Total",
    saveInvoice: "Save invoice",
    clear: "New",
    remainingHint: (remaining) => "Remaining on this project: " + remaining,
    search: "Search invoices...",
    allStatuses: "All statuses",
    from: "Due from",
    to: "Due to",
    noMatch: "No matching invoices",
    noMatchText: "Try a different search or filter."
  },
  ar: {
    over: (remaining) => "هذا المبلغ يتجاوز سعر المشروع. المتبقي على هذا المشروع " + remaining + " فقط.",
    full: "تمت فوترة هذا المشروع بالكامل.",
    method: "طريقة الدفع",
    methods: { "Cash": "نقداً", "Bank transfer": "تحويل بنكي", "Card": "بطاقة", "STC Pay": "STC Pay", "Apple Pay": "Apple Pay", "Other": "أخرى" },
    invoiceNumber: "رقم الفاتورة",
    auto: "تلقائي",
    date: "التاريخ",
    type: "النوع",
    credit: "آجل",
    cash: "نقداً",
    client: "العميل",
    projectDetails: "تفاصيل المشروع",
    projectName: "اسم المشروع",
    description: "البيان",
    descPlaceholder: "مثال: التصميم والتطوير",
    amount: "المبلغ (ر.س)",
    subtotal: "المبلغ",
    taxRate: "الضريبة (%)",
    tax: "الضريبة",
    total: "الإجمالي",
    saveInvoice: "حفظ الفاتورة",
    clear: "جديد",
    remainingHint: (remaining) => "المتبقي على هذا المشروع: " + remaining,
    search: "ابحث عن الفواتير...",
    allStatuses: "كل الحالات",
    from: "الاستحقاق من",
    to: "الاستحقاق إلى",
    noMatch: "لا توجد فواتير مطابقة",
    noMatchText: "جرّب بحثاً أو فلتراً آخر."
  }
};
const L = text[lang];

const W = lang === "ar"
  ? {
      noClient: "يرجى التأكد من وجود عميل لهذه الفاتورة.",
      button: "واتساب",
      message: (name, code, project, total, due, business) =>
        "مرحباً " + name + "،\nفاتورتكم رقم " + code + " عن مشروع \"" + project + "\"\nالإجمالي: " + total + "\nتاريخ الاستحقاق: " + due + "\nمرفق ملف الفاتورة. شكراً لكم.\n" + business
    }
  : {
      noClient: "Please make sure this invoice has a client.",
      button: "WhatsApp",
      message: (name, code, project, total, due, business) =>
        "Hello " + name + ",\nYour invoice " + code + " for \"" + project + "\"\nTotal: " + total + "\nDue date: " + due + "\nThe invoice PDF is attached. Thank you.\n" + business
    };

let currentUser;
let clients = [];
let projects = [];
let invoices = [];
let profile = {};
let editingId = null;
let highlightId = null;

export async function show(user, invoiceId) {
  currentUser = user;
  editingId = null;
  highlightId = invoiceId || null;

  const [projectSnap, clientSnap, invoiceSnap, profileSnap] = await Promise.all([
    getDocs(query(collection(db, "projects"), where("userId", "==", user.uid))),
    getDocs(query(collection(db, "clients"), where("userId", "==", user.uid))),
    getDocs(query(collection(db, "invoices"), where("userId", "==", user.uid))),
    getDoc(doc(db, "profiles", user.uid)).catch(() => null)
  ]);

  projects = projectSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  clients = clientSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  invoices = invoiceSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  invoices.sort((a, b) => (b.dueDate || "").localeCompare(a.dueDate || ""));
  profile = profileSnap && profileSnap.exists() ? profileSnap.data() : {};
  clients.sort((a, b) => a.name.localeCompare(b.name));

  showPage();
}

async function loadInvoices() {
  const q = query(collection(db, "invoices"), where("userId", "==", currentUser.uid));
  const snapshot = await getDocs(q);
  invoices = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  invoices.sort((a, b) => (b.dueDate || "").localeCompare(a.dueDate || ""));
  showPage();
}

function round(value) {
  return Math.round(value * 100) / 100;
}

function localDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function invoiceCode(inv) {
  return "INV-" + inv.id.slice(0, 4).toUpperCase();
}

function issuedAtFor(date, editing) {
  if (editing && editing.issuedAt && editing.issuedAt.slice(0, 10) === date) return editing.issuedAt;
  return date + "T" + new Date().toISOString().slice(11, 19) + "Z";
}

function utf8Bytes(value) {
  return Array.from(new TextEncoder().encode(String(value)));
}

function tlv(tag, value) {
  const bytes = utf8Bytes(value);
  return [tag, bytes.length, ...bytes];
}

// Saudi tax invoice QR: 5 fields (seller, VAT number, time, total, VAT), TLV, Base64
function qrPayload(inv, sellerName, total, tax) {
  const issued = inv.issuedAt || ((inv.issueDate || localDate()) + "T00:00:00Z");
  const bytes = [
    ...tlv(1, sellerName),
    ...tlv(2, profile.vatNumber),
    ...tlv(3, issued),
    ...tlv(4, total.toFixed(2)),
    ...tlv(5, tax.toFixed(2))
  ];
  return btoa(String.fromCharCode(...bytes));
}

function drawQr(pdf, data, x, y, size) {
  const qr = window.qrcode(0, "M");
  qr.addData(data);
  qr.make();

  const count = qr.getModuleCount();
  const cell = size / count;

  pdf.setFillColor(255, 255, 255);
  pdf.rect(x - 2, y - 2, size + 4, size + 4, "F");
  pdf.setFillColor(0, 0, 0);

  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) {
        pdf.rect(x + col * cell, y + row * cell, cell + 0.05, cell + 0.05, "F");
      }
    }
  }
}

function totalOfInvoice(inv) {
  return inv.total != null ? Number(inv.total) : Number(inv.amount);
}

function typeLabel(type) {
  return type === "Cash" ? L.cash : L.credit;
}

function remainingFor(projectId, ignoreId) {
  const project = projects.find((p) => p.id === projectId);
  const others = invoices
    .filter((i) => i.projectId === projectId && i.id !== ignoreId)
    .reduce((total, i) => total + Number(i.amount), 0);
  return totalOf(project) - others;
}

function formHtml(editing) {
  const clientOptions = clients.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
  const methodOptions = Object.keys(L.methods).map((key) => `<option value="${key}">${L.methods[key]}</option>`).join("");
  const noProjects = projects.length === 0;
  const taxOn = !!profile.taxEnabled;

  return `
    <section class="panel doc-form">
      <div class="doc-title">
        <h2>${editing ? t("editInvoice") : t("addInvoice")}</h2>
        <span class="doc-number">${editing ? invoiceCode(editing) : L.auto}</span>
      </div>
      <form id="invoiceForm">
        <div class="doc-box">
          <div class="doc-grid">
            <div class="field">
              <label>${L.invoiceNumber}</label>
              <input type="text" readonly value="${editing ? invoiceCode(editing) : L.auto}">
            </div>
            <div class="field">
              <label for="issueDate">${L.date}</label>
              <input id="issueDate" name="issueDate" type="date" required>
            </div>
            <div class="field">
              <label for="clientId">${L.client}</label>
              <select id="clientId" name="clientId" required>
                <option value="">${t("selectClient")}</option>
                ${clientOptions}
              </select>
            </div>
            <div class="field">
              <label for="invoiceType">${L.type}</label>
              <select id="invoiceType" name="type">
                <option value="Credit">${L.credit}</option>
                <option value="Cash">${L.cash}</option>
              </select>
            </div>
            <div class="field">
              <label for="dueDate">${t("dueDate")}</label>
              <input id="dueDate" name="dueDate" type="date" required>
            </div>
            <div class="field">
              <label for="invoiceMethod">${L.method}</label>
              <select id="invoiceMethod" name="method">${methodOptions}</select>
            </div>
          </div>
        </div>

        <div class="doc-box">
          <h3>${L.projectDetails}</h3>
          <div class="doc-lines-head">
            <span>${L.projectName}</span>
            <span>${L.description}</span>
            <span>${L.amount}</span>
          </div>
          <div class="doc-line">
            <div class="field">
              <select id="projectId" name="projectId" required>
                <option value="">${t("selectProject")}</option>
              </select>
            </div>
            <div class="field">
              <input id="description" name="description" type="text" maxlength="150" placeholder="${escapeHtml(L.descPlaceholder)}">
            </div>
            <div class="field">
              <input id="amount" name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00">
            </div>
          </div>
          <p class="form-note" id="remainingNote"></p>
        </div>

        <div class="doc-totals">
          <div class="doc-total-box"><span>${L.subtotal}</span><strong id="subAmount">0.00</strong></div>
          <div class="field" ${taxOn ? "" : "hidden"}>
            <label for="taxRate">${L.taxRate}</label>
            <input id="taxRate" name="taxRate" type="number" min="0" max="100" step="0.01" value="0">
          </div>
          <div class="doc-total-box" ${taxOn ? "" : "hidden"}><span>${L.tax}</span><strong id="taxAmount">0.00</strong></div>
          <div class="doc-total-box"><span>${L.total}</span><strong id="totalAmount">0.00</strong></div>
        </div>

        ${noProjects ? `<div class="form-note">${t("needProject")}</div>` : ""}
        <div class="form-note error" id="invoiceError" hidden></div>

        <div class="doc-actions">
          <button class="button primary" type="submit" ${noProjects ? "disabled" : ""}>${icon(editing ? "check" : "plus", 15)} ${editing ? t("saveChanges") : L.saveInvoice}</button>
          <button class="button" type="button" id="clearForm">${editing ? t("cancel") : L.clear}</button>
          ${editing ? `<button class="button" type="button" id="pdfNow">${icon("file", 15)} ${t("pdf")}</button>` : ""}
        </div>
      </form>
    </section>
  `;
}

function showPage() {
  if (!location.hash.startsWith("#invoices")) return;

  const editing = invoices.find((i) => i.id === editingId);

  const rows = invoices.map((inv, i) => {
    const project = projects.find((p) => p.id === inv.projectId);
    const isPaid = inv.status === "Paid";
    const clientName = project ? project.clientName : "";
    const projectTitle = project ? project.title : inv.projectTitle;
    const tax = Number(inv.tax || 0);
    const searchText = (
      projectTitle + " " + clientName + " " + invoiceCode(inv) + " " + inv.status + " " + inv.dueDate + " " +
      inv.amount + " " + (inv.method || "") + " " + (L.methods[inv.method] || "") + " " +
      (inv.type || "") + " " + typeLabel(inv.type) + " " + (inv.description || "")
    ).toLowerCase();

    return `
      <tr id="invoice-${inv.id}" data-text="${escapeHtml(searchText)}" data-status="${escapeHtml(inv.status)}" data-date="${escapeHtml(inv.dueDate || "")}">
        <td>
          <div class="table-project">
            <span class="project-symbol ${i % 3 === 1 ? "blue" : i % 3 === 2 ? "amber" : ""}">${icon("file", 15)}</span>
            <div>
              <strong>${escapeHtml(projectTitle)}</strong>
              <div class="row-main"><small>#${invoiceCode(inv)} · ${typeLabel(inv.type)}</small></div>
              ${inv.description ? `<div class="row-main"><small>${escapeHtml(inv.description)}</small></div>` : ""}
            </div>
          </div>
        </td>
        <td>${escapeHtml(clientName || "—")}</td>
        <td class="amount">${moneyText(totalOfInvoice(inv))}${tax ? `<div class="row-main"><small>${L.tax} ${moneyText(tax)}</small></div>` : ""}</td>
        <td>${dateText(inv.dueDate)}</td>
        <td>${badge(inv.status)}${inv.method ? `<div class="row-main"><small>${escapeHtml(L.methods[inv.method] || inv.method)}</small></div>` : ""}</td>
        <td>
          <div class="actions">
            <button class="button ghost small" data-action="pdf" data-id="${inv.id}">${t("pdf")}</button>
            <button class="button ghost small" data-action="whatsapp" data-id="${inv.id}">${W.button}</button>
            <button class="button ghost small" data-action="toggle" data-id="${inv.id}">${t(isPaid ? "markUnpaid" : "markPaid")}</button>
            <button class="button ghost small" data-action="edit" data-id="${inv.id}">${t("edit")}</button>
            <button class="button ghost small danger" data-action="delete" data-id="${inv.id}" aria-label="${t("delete")}">${icon("trash", 15)}</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  const filters = `
    <div class="filters">
      <div class="field">
        <label for="invoiceStatusFilter">${t("status")}</label>
        <select id="invoiceStatusFilter">
          <option value="">${L.allStatuses}</option>
          <option value="Paid">${t("paid")}</option>
          <option value="Unpaid">${t("unpaid")}</option>
        </select>
      </div>
      <div class="field">
        <label for="invoiceFrom">${L.from}</label>
        <input id="invoiceFrom" type="date">
      </div>
      <div class="field">
        <label for="invoiceTo">${L.to}</label>
        <input id="invoiceTo" type="date">
      </div>
    </div>
  `;

  const list = invoices.length
    ? filters + `<div class="table-wrap">
         <table class="data-table">
           <thead>
             <tr><th>${t("invoice")}</th><th>${t("client")}</th><th>${t("amount")}</th><th>${t("dueDate")}</th><th>${t("status")}</th><th>${t("actions")}</th></tr>
           </thead>
           <tbody>${rows}</tbody>
         </table>
       </div>
       <div id="noMatch" hidden>
         <div class="empty-state">
           <div class="empty-icon">${icon("search", 20)}</div>
           <strong>${L.noMatch}</strong>
           <p>${L.noMatchText}</p>
         </div>
       </div>`
    : empty("noInvoices", "noInvoicesText", "invoices");

  $("#mainContent").innerHTML = `
    ${heading(t("invoicesHeading"), t("invoicesSub"))}
    ${formHtml(editing)}
    <section class="panel">
      <div class="list-tools">
        <h2>${t("allInvoices")} <span class="count-pill" id="invoiceCount">${number(invoices.length)}</span></h2>
        <div class="search-wrap">
          ${icon("search", 15)}
          <input class="search-input" id="invoiceSearch" type="search" placeholder="${L.search}">
        </div>
      </div>
      ${list}
    </section>
  `;

  setupForm(editing);

  if (invoices.length) {
    ["invoiceSearch", "invoiceStatusFilter", "invoiceFrom", "invoiceTo"].forEach((id) => {
      $("#" + id).oninput = filterInvoices;
    });
  } else {
    $("#invoiceSearch").disabled = true;
  }

  document.querySelectorAll("button[data-action]").forEach((button) => {
    button.onclick = () => handleAction(button.dataset.action, button.dataset.id);
  });

  if (highlightId) {
    const row = document.getElementById("invoice-" + highlightId);
    highlightId = null;
    if (row) {
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      row.classList.add("row-highlight");
    }
  }
}

function setupForm(editing) {
  $("#issueDate").value = localDate();
  $("#dueDate").value = localDate(14);

  $("#invoiceForm").onsubmit = saveInvoice;
  $("#invoiceForm").oninput = () => {
    $("#invoiceError").hidden = true;
  };

  $("#clientId").onchange = () => fillProjects("");
  $("#projectId").onchange = updateNote;
  $("#amount").oninput = recalc;
  $("#taxRate").oninput = recalc;

  $("#clearForm").onclick = () => {
    editingId = null;
    showPage();
  };

  if (editing) {
    const project = projects.find((p) => p.id === editing.projectId);
    $("#clientId").value = project ? project.clientId : "";
    fillProjects(editing.projectId);
    $("#description").value = editing.description || "";
    $("#amount").value = editing.amount;
    $("#issueDate").value = editing.issueDate || editing.dueDate || localDate();
    $("#dueDate").value = editing.dueDate || localDate();
    $("#invoiceType").value = editing.type || "Credit";
    $("#invoiceMethod").value = editing.method || "Cash";
    $("#taxRate").value = editing.taxRate || 0;
    $("#pdfNow").onclick = () => downloadPdf(editing);
  }

  if (!editing && profile.taxEnabled) {
    $("#taxRate").value = profile.taxRate != null ? profile.taxRate : 15;
  }

  recalc();
}

function fillProjects(selectedId) {
  const clientId = $("#clientId").value;
  const list = projects.filter((p) => p.clientId === clientId);
  const options = list.map((p) => `<option value="${p.id}">${escapeHtml(p.title)}</option>`).join("");

  $("#projectId").innerHTML = `<option value="">${t("selectProject")}</option>` + options;
  $("#projectId").value = selectedId;
  updateNote();
}

function updateNote() {
  const projectId = $("#projectId").value;
  $("#remainingNote").textContent = projectId ? L.remainingHint(moneyText(remainingFor(projectId, editingId))) : "";
}

function recalc() {
  const amount = Number($("#amount").value) || 0;
  const rate = Number($("#taxRate").value) || 0;
  const tax = round((amount * rate) / 100);

  $("#subAmount").textContent = amount.toFixed(2);
  $("#taxAmount").textContent = tax.toFixed(2);
  $("#totalAmount").textContent = round(amount + tax).toFixed(2);
}

function filterInvoices() {
  const searchText = $("#invoiceSearch").value.trim().toLowerCase();
  const status = $("#invoiceStatusFilter").value;
  const from = $("#invoiceFrom").value;
  const to = $("#invoiceTo").value;
  let visible = 0;

  document.querySelectorAll("tr[data-text]").forEach((row) => {
    const date = row.dataset.date;
    const match =
      row.dataset.text.includes(searchText) &&
      (status === "" || row.dataset.status === status) &&
      (from === "" || date >= from) &&
      (to === "" || date <= to);

    row.hidden = !match;
    if (match) visible++;
  });

  $("#invoiceCount").textContent = number(visible);
  $("#noMatch").hidden = visible !== 0;
}

async function handleAction(action, id) {
  const inv = invoices.find((i) => i.id === id);

  if (action === "pdf") {
    downloadPdf(inv);
    return;
  }

  if (action === "whatsapp") {
    sendInvoice(inv);
    return;
  }

  if (action === "edit") {
    editingId = id;
    showPage();
    $("#invoiceForm").scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  if (action === "toggle") {
    const newStatus = inv.status === "Paid" ? "Unpaid" : "Paid";
    await updateDoc(doc(db, "invoices", id), { status: newStatus });
    await loadInvoices();
    showToast(t("statusUpdated"));
    return;
  }

  if (action === "delete") {
    if (!confirm(t("deleteConfirm"))) return;
    await deleteDoc(doc(db, "invoices", id));
    if (editingId === id) editingId = null;
    await loadInvoices();
    showToast(t("deleted"));
  }
}

async function saveInvoice(event) {
  event.preventDefault();
  const form = event.target;
  if (!form.reportValidity()) return;

  const values = Object.fromEntries(new FormData(form));
  const project = projects.find((p) => p.id === values.projectId);
  const amount = Number(values.amount);
  const rate = Number(values.taxRate) || 0;
  const tax = round((amount * rate) / 100);

  const remaining = remainingFor(values.projectId, editingId);
  if (amount - remaining > 0.001) {
    const box = $("#invoiceError");
    box.textContent = remaining <= 0 ? L.full : L.over(moneyText(remaining));
    box.hidden = false;
    return;
  }

  const editing = invoices.find((i) => i.id === editingId);

  let status = "Unpaid";
  if (values.type === "Cash") {
    status = "Paid";
  } else if (editing && editing.type !== "Cash") {
    status = editing.status;
  }

  const data = {
    projectId: values.projectId,
    projectTitle: project.title + " (" + project.clientName + ")",
    description: values.description.trim(),
    amount: amount,
    taxRate: rate,
    tax: tax,
    total: round(amount + tax),
    issueDate: values.issueDate,
    dueDate: values.dueDate,
    type: values.type,
    method: values.method,
    issuedAt: issuedAtFor(values.issueDate, editing),
    taxInvoice: profile.taxEnabled ? true : !!(editing && editing.taxInvoice),
    status: status
  };

  try {
    if (editing) {
      await updateDoc(doc(db, "invoices", editingId), data);
      editingId = null;
      await loadInvoices();
      showToast(t("updated"));
      return;
    }

    await addDoc(collection(db, "invoices"), { ...data, userId: currentUser.uid });
    await loadInvoices();
    showToast(t("addedInvoice"));
  } catch (error) {
    showToast(error.message);
  }
}

function sendInvoice(inv) {
  const project = projects.find((p) => p.id === inv.projectId);
  const client = project ? clients.find((c) => c.id === project.clientId) : null;

  if (!client) {
    showToast(W.noClient);
    return;
  }

  downloadPdf(inv);

  const business = profile.businessName || userName(currentUser);
  openWhatsapp(
    client.phone,
    W.message(client.name, invoiceCode(inv), project.title, moneyText(totalOfInvoice(inv)), dateText(inv.dueDate), business)
  );
}

function downloadPdf(inv) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();

  const project = projects.find((p) => p.id === inv.projectId);
  const client = project ? clients.find((c) => c.id === project.clientId) : null;
  const invoiceNo = invoiceCode(inv);
  const isPaid = inv.status === "Paid";
  const subtotal = Number(inv.amount);
  const tax = Number(inv.tax || 0);
  const total = totalOfInvoice(inv);
  const issued = inv.issueDate || localDate();
  const typeText = inv.type === "Cash" ? "Cash invoice" : "Credit invoice";
  const taxInvoice = !!inv.taxInvoice && !!profile.vatNumber;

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
  pdf.text(taxInvoice ? "TAX INVOICE" : "INVOICE", titleX, 28);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text("#" + invoiceNo, 190, 20, { align: "right" });
  pdf.text("Issued " + issued, 190, 28, { align: "right" });
  pdf.text(typeText, 190, 36, { align: "right" });

  // Billed to / From
  pdf.setTextColor(...gray);
  pdf.setFontSize(9);
  pdf.text("BILLED TO", 20, 62);
  pdf.text("FROM", 120, 62);

  pdf.setTextColor(...dark);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(client ? client.name : "-", 20, 71);
  pdf.text(pdf.splitTextToSize(businessName, 70), 120, 71);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(...gray);
  const clientLines = client
    ? [client.phone, client.email, taxInvoice && client.vatNumber ? "VAT No: " + client.vatNumber : "", addressLines(client).join(", ")].filter(Boolean)
    : [];
  pdf.text(pdf.splitTextToSize(clientLines.join("\n"), 90), 20, 78);

  const fromLines = [];
  if (profile.businessName && profile.ownerName) fromLines.push(profile.ownerName);
  if (profile.phone) fromLines.push(profile.phone);
  fromLines.push(contactEmail);
  if (taxInvoice) fromLines.push("VAT No: " + profile.vatNumber);
  if (profile.address) fromLines.push(...pdf.splitTextToSize(profile.address, 70));
  pdf.text(fromLines, 120, 78);

  // Details boxes
  const boxes = [
    ["ISSUE DATE", issued, dark],
    ["DUE DATE", inv.dueDate || "-", dark],
    ["STATUS", isPaid ? "PAID" : "UNPAID", isPaid ? green : red]
  ];

  boxes.forEach((box, i) => {
    const x = 20 + i * 59;
    pdf.setFillColor(243, 244, 248);
    pdf.roundedRect(x, 102, 52, 22, 3, 3, "F");
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(...gray);
    pdf.text(box[0], x + 5, 110);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(...box[2]);
    pdf.text(box[1], x + 5, 118);
  });

  // Table
  pdf.setFillColor(...dark);
  pdf.rect(20, 132, 170, 10, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("DESCRIPTION", 25, 138.5);
  pdf.text("AMOUNT", 185, 138.5, { align: "right" });

  pdf.setTextColor(...dark);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  const title = project ? project.title : inv.projectTitle;
  const descLines = pdf.splitTextToSize(title + (inv.description ? "\n" + inv.description : ""), 110);
  pdf.text(descLines, 25, 153);
  pdf.text(subtotal.toFixed(2) + " SAR", 185, 153, { align: "right" });

  const lineY = 153 + descLines.length * 5.5 + 4;
  pdf.setDrawColor(229, 231, 235);
  pdf.line(20, lineY, 190, lineY);

  // Payment method (left) and totals (right)
  let ty = lineY + 12;
  const totalsY = ty;

  if (inv.method) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(...gray);
    pdf.text("Payment method", 20, ty);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(...dark);
    pdf.text(inv.method, 20, ty + 7);
  }

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(...gray);
  pdf.text("Subtotal", 130, ty);
  pdf.text(subtotal.toFixed(2) + " SAR", 190, ty, { align: "right" });
  ty += 8;

  if (tax > 0) {
    pdf.text("Tax (" + Number(inv.taxRate || 0) + "%)", 130, ty);
    pdf.text(tax.toFixed(2) + " SAR", 190, ty, { align: "right" });
    ty += 8;
    pdf.text("Total", 130, ty);
    pdf.text(total.toFixed(2) + " SAR", 190, ty, { align: "right" });
    ty += 8;
  }

  pdf.text("Paid", 130, ty);
  pdf.text(isPaid ? total.toFixed(2) + " SAR" : "0.00 SAR", 190, ty, { align: "right" });
  ty += 8;

  pdf.setFillColor(...purple);
  pdf.roundedRect(125, ty, 65, 16, 3, 3, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("BALANCE DUE", 130, ty + 10);
  pdf.setFontSize(12);
  pdf.text(isPaid ? "0.00 SAR" : total.toFixed(2) + " SAR", 186, ty + 10, { align: "right" });
  ty += 30;

  // QR code (tax invoices)
  if (taxInvoice) {
    drawQr(pdf, qrPayload(inv, businessName, total, tax), 22, totalsY + 16, 32);
  }

  // Payment details
  if (profile.paymentNote && ty < 245) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(...gray);
    pdf.text("PAYMENT DETAILS", 20, ty);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(...dark);
    pdf.text(pdf.splitTextToSize(profile.paymentNote, 170), 20, ty + 8);
  }

  // Footer
  pdf.setDrawColor(229, 231, 235);
  pdf.line(20, 272, 190, 272);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...gray);
  pdf.text("Thank you for your business.", 105, 280, { align: "center" });
  pdf.text(businessName, 105, 286, { align: "center" });

  pdf.save(invoiceNo + ".pdf");
}