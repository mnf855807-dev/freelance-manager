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
  $, t, lang, icon, escapeHtml, number, moneyText, dateText, empty,
  heading, field, showToast, userName, totalOf, addressLines
} from "./shell.js";
import { clientCode, numberClients } from "./numbers.js";

const text = {
  en: {
    heading: "Record every payment you receive.",
    sub: "Receipt vouchers show the money received from your clients.",
    allReceipts: "All receipts",
    searchReceipts: "Search receipts...",
    receipt: "Receipt",
    credit: "Credit",
    client: "Client",
    project: "Project",
    method: "Payment method",
    date: "Date",
    amount: "Amount (SAR)",
    notes: "Notes",
    invoiceOptional: "Invoice (optional)",
    noInvoice: "No invoice (advance payment)",
    selectClient: "Select a client",
    selectProject: "Select a project",
    addReceipt: "New receipt voucher",
    addSub: "Record a payment received from a client.",
    save: "Create receipt",
    needClient: "Add a client first.",
    over: (remaining) => "This is more than the project balance. Only " + remaining + " remaining on this project.",
    paidAlready: "This project is already fully paid.",
    added: "Receipt created.",
    deleteLinked: "Delete this receipt? The linked invoice will go back to Unpaid.",
    noReceipts: "No receipts yet",
    noReceiptsText: "Create your first receipt voucher when a client pays you.",
    noMatch: "No matching receipts",
    noMatchText: "Try a different search."
  },
  ar: {
    heading: "سجّل كل دفعة تستلمها.",
    sub: "تُظهر سندات القبض الأموال المستلمة من عملائك.",
    allReceipts: "كل السندات",
    searchReceipts: "ابحث في السندات...",
    receipt: "السند",
    credit: "دائن",
    client: "العميل",
    project: "المشروع",
    method: "طريقة الدفع",
    date: "التاريخ",
    amount: "المبلغ (ر.س)",
    notes: "ملاحظات",
    invoiceOptional: "الفاتورة (اختياري)",
    noInvoice: "بدون فاتورة (دفعة مقدمة)",
    selectClient: "اختر عميلاً",
    selectProject: "اختر مشروعاً",
    addReceipt: "سند قبض جديد",
    addSub: "سجّل دفعة مستلمة من عميل.",
    save: "إنشاء السند",
    needClient: "أضف عميلاً أولاً.",
    over: (remaining) => "هذا المبلغ أكبر من رصيد المشروع. المتبقي على هذا المشروع " + remaining + " فقط.",
    paidAlready: "هذا المشروع مدفوع بالكامل.",
    added: "تم إنشاء السند.",
    deleteLinked: "هل تريد حذف هذا السند؟ ستعود الفاتورة المرتبطة به إلى غير مدفوعة.",
    noReceipts: "لا توجد سندات بعد",
    noReceiptsText: "أنشئ أول سند قبض عندما يدفع لك عميل.",
    noMatch: "لا توجد سندات مطابقة",
    noMatchText: "جرّب بحثاً آخر."
  }
};
const L = text[lang];

const methodNames = lang === "ar"
  ? { "Cash": "نقداً", "Bank transfer": "تحويل بنكي", "Card": "بطاقة", "STC Pay": "STC Pay", "Apple Pay": "Apple Pay", "Other": "أخرى" }
  : { "Cash": "Cash", "Bank transfer": "Bank transfer", "Card": "Card", "STC Pay": "STC Pay", "Apple Pay": "Apple Pay", "Other": "Other" };

let currentUser;
let clients = [];
let projects = [];
let invoices = [];
let receipts = [];
let profile = {};

export async function show(user) {
  currentUser = user;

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
  receipts.sort((a, b) => (b.receiptNo || 0) - (a.receiptNo || 0));

  showPage();
}

async function refresh() {
  const [invoiceSnap, receiptSnap] = await Promise.all([
    getDocs(query(collection(db, "invoices"), where("userId", "==", currentUser.uid))),
    getDocs(query(collection(db, "receipts"), where("userId", "==", currentUser.uid)))
  ]);

  invoices = invoiceSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  receipts = receiptSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  receipts.sort((a, b) => (b.receiptNo || 0) - (a.receiptNo || 0));
  showPage();
}

function receiptCode(r) {
  return "RV-" + String(r.receiptNo || 0).padStart(4, "0");
}

function invoiceCode(inv) {
  return "#INV-" + inv.id.slice(0, 4).toUpperCase();
}

function localToday() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function paidSoFar(project) {
  const fromInvoices = invoices
    .filter((i) => i.projectId === project.id && i.status === "Paid")
    .reduce((total, i) => total + Number(i.amount), 0);
  const advances = receipts
    .filter((r) => r.projectId === project.id && !r.invoiceId)
    .reduce((total, r) => total + Number(r.amount), 0);
  return fromInvoices + advances;
}

function showPage() {
  if (!location.hash.startsWith("#receipts")) return;

  const rows = receipts.map((r) => {
    const code = clientCode({ clientNo: r.clientNo });
    const searchText = (receiptCode(r) + " " + r.clientName + " " + code + " " + r.projectTitle + " " + r.date + " " + r.amount).toLowerCase();

    return `
      <tr data-search="${escapeHtml(searchText)}">
        <td>
          <strong>${receiptCode(r)}</strong>
          <div class="row-main"><small>${dateText(r.date)}</small></div>
        </td>
        <td>
          ${escapeHtml(r.clientName)}
          <div class="row-main"><small>${code}</small></div>
        </td>
        <td>
          ${escapeHtml(r.projectTitle)}
          ${r.invoiceLabel ? `<div class="row-main"><small>${escapeHtml(r.invoiceLabel)}</small></div>` : ""}
        </td>
        <td>${escapeHtml(methodNames[r.method] || r.method || "—")}</td>
        <td class="amount" style="color:#16a34a">${moneyText(r.amount)}</td>
        <td>
          <div class="actions">
            <button class="button ghost small" data-action="pdf" data-id="${r.id}">${t("pdf")}</button>
            <button class="button ghost small danger" data-action="delete" data-id="${r.id}" aria-label="${t("delete")}">${icon("trash", 15)}</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  const list = receipts.length
    ? `<div class="table-wrap">
         <table class="data-table">
           <thead>
             <tr><th>${L.receipt}</th><th>${L.client}</th><th>${L.project}</th><th>${L.method}</th><th>${L.credit}</th><th>${t("actions")}</th></tr>
           </thead>
           <tbody>${rows}</tbody>
         </table>
       </div>
       <div id="noReceiptMatch" hidden>${empty(L.noMatch, L.noMatchText, "search")}</div>`
    : empty(L.noReceipts, L.noReceiptsText, "receipts");

  const clientOptions = clients
    .map((c) => `<option value="${c.id}">${escapeHtml(clientCode(c))} · ${escapeHtml(c.name)}</option>`)
    .join("");
  const methodOptions = Object.keys(methodNames)
    .map((key) => `<option value="${key}">${methodNames[key]}</option>`)
    .join("");
  const noClients = clients.length === 0;

  $("#mainContent").innerHTML = `
    ${heading(L.heading, L.sub)}
    <div class="page-layout">
      <section class="panel">
        <div class="list-tools">
          <h2>${L.allReceipts} <span class="count-pill">${number(receipts.length)}</span></h2>
          <div class="search-wrap">
            ${icon("search", 15)}
            <input class="search-input" id="receiptSearch" type="search" placeholder="${L.searchReceipts}">
          </div>
        </div>
        ${list}
      </section>
      <aside class="panel form-panel">
        <h2>${L.addReceipt}</h2>
        <p>${L.addSub}</p>
        <form class="form-grid" id="receiptForm">
          <div class="field">
            <label for="clientId">${L.client}</label>
            <select id="clientId" name="clientId" required>
              <option value="">${L.selectClient}</option>
              ${clientOptions}
            </select>
          </div>
          <div class="field">
            <label for="projectId">${L.project}</label>
            <select id="projectId" name="projectId" required>
              <option value="">${L.selectProject}</option>
            </select>
          </div>
          <div class="field">
            <label for="invoiceId">${L.invoiceOptional}</label>
            <select id="invoiceId" name="invoiceId">
              <option value="">${L.noInvoice}</option>
            </select>
          </div>
          ${field(L.amount, "amount", "number", "0.00", 'required min="0.01" step="0.01"')}
          ${field(L.date, "date", "date", "", "required")}
          <div class="field">
            <label for="receiptMethod">${L.method}</label>
            <select id="receiptMethod" name="method">${methodOptions}</select>
          </div>
          <div class="field">
            <label for="notes">${L.notes}</label>
            <textarea id="notes" name="notes" rows="2" maxlength="300"></textarea>
          </div>
          ${noClients ? `<div class="form-note">${L.needClient}</div>` : ""}
          <div class="form-note error" id="receiptError" hidden></div>
          <button class="button primary" type="submit" ${noClients ? "disabled" : ""}>${icon("plus", 15)} ${L.save}</button>
        </form>
      </aside>
    </div>
  `;

  $("#date").value = localToday();
  $("#clientId").onchange = fillProjects;
  $("#projectId").onchange = fillInvoices;
  $("#invoiceId").onchange = syncAmount;
  $("#receiptForm").onsubmit = saveReceipt;
  $("#receiptForm").oninput = () => {
    $("#receiptError").hidden = true;
  };
  $("#receiptSearch").oninput = filterReceipts;

  document.querySelectorAll("button[data-action]").forEach((button) => {
    button.onclick = () => handleAction(button.dataset.action, button.dataset.id);
  });
}

function fillProjects() {
  const list = projects.filter((p) => p.clientId === $("#clientId").value);
  const options = list.map((p) => `<option value="${p.id}">${escapeHtml(p.title)}</option>`).join("");
  $("#projectId").innerHTML = `<option value="">${L.selectProject}</option>` + options;
  fillInvoices();
}

function fillInvoices() {
  const projectId = $("#projectId").value;
  const unpaid = invoices.filter((i) => i.projectId === projectId && i.status !== "Paid");
  const options = unpaid.map((i) => `<option value="${i.id}">${invoiceCode(i)} — ${moneyText(i.amount)}</option>`).join("");
  $("#invoiceId").innerHTML = `<option value="">${L.noInvoice}</option>` + options;
  syncAmount();
}

function syncAmount() {
  const invoice = invoices.find((i) => i.id === $("#invoiceId").value);
  const amount = $("#amount");

  if (invoice) {
    amount.value = invoice.amount;
    amount.readOnly = true;
  } else {
    if (amount.readOnly) amount.value = "";
    amount.readOnly = false;
  }
}

function filterReceipts() {
  const textValue = $("#receiptSearch").value.trim().toLowerCase();
  let visible = 0;

  document.querySelectorAll("tr[data-search]").forEach((row) => {
    const match = row.dataset.search.includes(textValue);
    row.hidden = !match;
    if (match) visible++;
  });

  const none = $("#noReceiptMatch");
  if (none) none.hidden = visible !== 0;
}

function showError(message) {
  const box = $("#receiptError");
  box.textContent = message;
  box.hidden = false;
}

async function saveReceipt(event) {
  event.preventDefault();
  const form = event.target;
  if (!form.reportValidity()) return;

  const values = Object.fromEntries(new FormData(form));
  const client = clients.find((c) => c.id === values.clientId);
  const project = projects.find((p) => p.id === values.projectId);
  const invoice = invoices.find((i) => i.id === values.invoiceId);
  const amount = invoice ? Number(invoice.amount) : Number(values.amount);

  if (!invoice) {
    const remaining = totalOf(project) - paidSoFar(project);
    if (amount - remaining > 0.001) {
      showError(remaining <= 0 ? L.paidAlready : L.over(moneyText(remaining)));
      return;
    }
  }

  try {
    const receiptNo = Math.max(0, ...receipts.map((r) => r.receiptNo || 0)) + 1;

    await addDoc(collection(db, "receipts"), {
      receiptNo: receiptNo,
      clientId: client.id,
      clientName: client.name,
      clientNo: client.clientNo || 0,
      projectId: project.id,
      projectTitle: project.title,
      invoiceId: invoice ? invoice.id : "",
      invoiceLabel: invoice ? invoiceCode(invoice) : "",
      amount: amount,
      date: values.date,
      method: values.method,
      notes: values.notes.trim(),
      userId: currentUser.uid
    });

    if (invoice) {
      await updateDoc(doc(db, "invoices", invoice.id), { status: "Paid", method: values.method });
    }

    await refresh();
    showToast(L.added);
  } catch (error) {
    showToast(error.message);
  }
}

async function handleAction(action, id) {
  const r = receipts.find((x) => x.id === id);

  if (action === "pdf") {
    downloadReceipt(r);
    return;
  }

  if (!confirm(r.invoiceId ? L.deleteLinked : t("deleteConfirm"))) return;

  try {
    if (r.invoiceId && invoices.some((i) => i.id === r.invoiceId)) {
      await updateDoc(doc(db, "invoices", r.invoiceId), { status: "Unpaid" });
    }
    await deleteDoc(doc(db, "receipts", id));
    await refresh();
    showToast(t("deleted"));
  } catch (error) {
    showToast(error.message);
  }
}

function downloadReceipt(r) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();

  const client = clients.find((c) => c.id === r.clientId);
  const code = receiptCode(r);
  const businessName = profile.businessName || userName(currentUser);
  const contactEmail = profile.email || currentUser.email;

  const purple = [98, 91, 246];
  const dark = [31, 36, 51];
  const gray = [120, 128, 145];
  const green = [22, 163, 74];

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
  pdf.text("RECEIPT VOUCHER", titleX, 28);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text("#" + code, 190, 22, { align: "right" });
  pdf.text("Date " + r.date, 190, 30, { align: "right" });

  // Received from / Received by
  pdf.setTextColor(...gray);
  pdf.setFontSize(9);
  pdf.text("RECEIVED FROM  " + clientCode({ clientNo: r.clientNo }), 20, 62);
  pdf.text("RECEIVED BY", 120, 62);

  pdf.setTextColor(...dark);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(pdf.splitTextToSize(r.clientName, 80), 20, 71);
  pdf.text(pdf.splitTextToSize(businessName, 70), 120, 71);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(...gray);

  const clientLines = client ? [client.phone, client.email, addressLines(client).join(", ")].filter(Boolean) : [];
  pdf.text(pdf.splitTextToSize(clientLines.join("\n"), 90), 20, 78);

  const fromLines = [];
  if (profile.businessName && profile.ownerName) fromLines.push(profile.ownerName);
  if (profile.phone) fromLines.push(profile.phone);
  fromLines.push(contactEmail);
  pdf.text(fromLines, 120, 78);

  // Detail boxes
  const boxes = [
    ["DATE", r.date, dark],
    ["PAYMENT METHOD", r.method || "-", dark],
    ["TYPE", r.invoiceId ? "INVOICE PAYMENT" : "ADVANCE PAYMENT", green]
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
    pdf.setFontSize(box[1].length > 14 ? 9 : 12);
    pdf.setTextColor(...box[2]);
    pdf.text(box[1], x + 5, 112);
  });

  // Description table
  pdf.setFillColor(...dark);
  pdf.rect(20, 132, 170, 10, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("DESCRIPTION", 25, 138.5);
  pdf.text("CREDIT (SAR)", 185, 138.5, { align: "right" });

  const description = ["Payment for project: " + r.projectTitle];
  if (r.invoiceLabel) description.push("Invoice " + r.invoiceLabel);

  pdf.setTextColor(...dark);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text(pdf.splitTextToSize(description.join("\n"), 120), 25, 153);
  pdf.text(Number(r.amount).toFixed(2), 185, 153, { align: "right" });

  pdf.setDrawColor(229, 231, 235);
  pdf.line(20, 168, 190, 168);

  // Amount box
  pdf.setFillColor(...green);
  pdf.roundedRect(105, 178, 85, 20, 3, 3, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("AMOUNT RECEIVED", 110, 186);
  pdf.setFontSize(13);
  pdf.text(Number(r.amount).toFixed(2) + " SAR", 186, 192, { align: "right" });

  // Notes
  if (r.notes) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(...gray);
    pdf.text("NOTES", 20, 212);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(...dark);
    pdf.text(pdf.splitTextToSize(r.notes, 170), 20, 220);
  }

  // Signatures
  pdf.setDrawColor(...gray);
  pdf.line(20, 250, 85, 250);
  pdf.line(125, 250, 190, 250);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...gray);
  pdf.text("Received by", 20, 256);
  pdf.text("Client signature", 125, 256);

  // Footer
  pdf.setDrawColor(229, 231, 235);
  pdf.line(20, 272, 190, 272);
  pdf.text("Thank you for your payment.", 105, 280, { align: "center" });
  pdf.text(businessName, 105, 286, { align: "center" });

  pdf.save(code + ".pdf");
}