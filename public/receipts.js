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
  heading, showToast, userName, totalOf, addressLines
} from "./shell.js";
import { clientCode, numberClients } from "./numbers.js";
import { openWhatsapp } from "./whatsapp.js";

const text = {
  en: {
    heading: "Record every payment you receive.",
    sub: "Receipt vouchers show the money received from your clients.",
    allReceipts: "All vouchers",
    searchReceipts: "Search vouchers...",
    voucher: "Receipt voucher",
    voucherNumber: "Voucher number",
    date: "Date",
    account: "Cashbox / Bank",
    cashbox: "Cashbox",
    bank: "Bank",
    method: "Payment method",
    totalDebit: "Total debit",
    details: "Details",
    client: "Client",
    project: "Project",
    invoice: "Invoice (optional)",
    noInvoice: "No invoice (advance)",
    credit: "Credit",
    notes: "Notes",
    addLine: "Add line",
    save: "Save voucher",
    clear: "New",
    selectClient: "Select a client",
    selectProject: "Select a project",
    needClient: "Add a client first.",
    needLine: "Add at least one complete line.",
    dupInvoice: "An invoice can only be used once in a voucher.",
    over: (remaining) => "This is more than the project balance. Only " + remaining + " remaining on this project.",
    paidAlready: "This project is already fully paid.",
    added: "Receipt voucher saved.",
    deleteLinked: "Delete this voucher? Linked invoices will go back to Unpaid.",
    deleteOne: "Delete this voucher?",
    receipt: "Voucher",
    account2: "Account",
    total: "Total",
    noReceipts: "No vouchers yet",
    noReceiptsText: "Create your first receipt voucher when a client pays you.",
    noMatch: "No matching vouchers",
    noMatchText: "Try a different search."
  },
  ar: {
    heading: "سجّل كل دفعة تستلمها.",
    sub: "تُظهر سندات القبض الأموال المستلمة من عملائك.",
    allReceipts: "كل السندات",
    searchReceipts: "ابحث في السندات...",
    voucher: "سند قبض",
    voucherNumber: "رقم السند",
    date: "التاريخ",
    account: "الصندوق / البنك",
    cashbox: "الصندوق",
    bank: "البنك",
    method: "طريقة الدفع",
    totalDebit: "إجمالي المدين",
    details: "التفاصيل",
    client: "العميل",
    project: "المشروع",
    invoice: "الفاتورة (اختياري)",
    noInvoice: "بدون فاتورة (دفعة مقدمة)",
    credit: "دائن",
    notes: "ملاحظات",
    addLine: "إضافة سطر",
    save: "حفظ السند",
    clear: "جديد",
    selectClient: "اختر عميلاً",
    selectProject: "اختر مشروعاً",
    needClient: "أضف عميلاً أولاً.",
    needLine: "أضف سطراً واحداً كاملاً على الأقل.",
    dupInvoice: "لا يمكن استخدام الفاتورة نفسها أكثر من مرة في السند.",
    over: (remaining) => "هذا المبلغ أكبر من رصيد المشروع. المتبقي على هذا المشروع " + remaining + " فقط.",
    paidAlready: "هذا المشروع مدفوع بالكامل.",
    added: "تم حفظ سند القبض.",
    deleteLinked: "هل تريد حذف هذا السند؟ ستعود الفواتير المرتبطة به إلى غير مدفوعة.",
    deleteOne: "هل تريد حذف هذا السند؟",
    receipt: "السند",
    account2: "الحساب",
    total: "الإجمالي",
    noReceipts: "لا توجد سندات بعد",
    noReceiptsText: "أنشئ أول سند قبض عندما يدفع لك عميل.",
    noMatch: "لا توجد سندات مطابقة",
    noMatchText: "جرّب بحثاً آخر."
  }
};
const L = text[lang];

const W = lang === "ar"
  ? {
      button: "واتساب",
      message: (name, code, total, date, business) =>
        "مرحباً " + name + "،\nتم استلام مبلغ " + total + " بتاريخ " + date + " (سند القبض " + code + ").\nمرفق ملف السند. شكراً لكم.\n" + business
    }
  : {
      button: "WhatsApp",
      message: (name, code, total, date, business) =>
        "Hello " + name + ",\nWe received " + total + " on " + date + " (receipt voucher " + code + ").\nThe voucher PDF is attached. Thank you.\n" + business
    };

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

  showPage();
}

async function refresh() {
  const [invoiceSnap, receiptSnap] = await Promise.all([
    getDocs(query(collection(db, "invoices"), where("userId", "==", currentUser.uid))),
    getDocs(query(collection(db, "receipts"), where("userId", "==", currentUser.uid)))
  ]);

  invoices = invoiceSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  receipts = receiptSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  showPage();
}

function receiptCode(no) {
  return "RV-" + String(no || 0).padStart(4, "0");
}

function invoiceCode(inv) {
    return "#INV-" + inv.id.slice(0, 4).toUpperCase();
  }
  
  function invoiceTotal(inv) {
    return inv.total != null ? Number(inv.total) : Number(inv.amount);
  }

function accountLabel(account) {
  if (account === "Bank") return L.bank;
  if (account === "Cashbox") return L.cashbox;
  return "—";
}

function localToday() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function cut(value, max) {
  const textValue = String(value || "");
  return textValue.length > max ? textValue.slice(0, max - 3) + "..." : textValue;
}

function nextNumber() {
  return Math.max(0, ...receipts.map((r) => r.receiptNo || 0)) + 1;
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

function vouchers() {
  const map = {};

  receipts.forEach((r) => {
    const key = String(r.receiptNo || r.id);
    if (!map[key]) {
      map[key] = { key, no: r.receiptNo || 0, date: r.date, account: r.account, method: r.method, notes: r.notes, lines: [] };
    }
    map[key].lines.push(r);
  });

  return Object.values(map)
    .map((v) => ({ ...v, total: v.lines.reduce((total, r) => total + Number(r.amount), 0) }))
    .sort((a, b) => b.no - a.no);
}

function lineText(r) {
  const ref = r.invoiceLabel ? " (" + escapeHtml(r.invoiceLabel) + ")" : "";
  return escapeHtml(r.clientName) + " · " + escapeHtml(r.projectTitle) + " — " + moneyText(r.amount) + ref;
}

function rowHtml() {
  const clientOptions = clients
    .map((c) => `<option value="${c.id}">${escapeHtml(clientCode(c))} · ${escapeHtml(c.name)}</option>`)
    .join("");

  return `
    <div class="voucher-line">
      <div class="field">
        <select class="line-client" required>
          <option value="">${L.selectClient}</option>
          ${clientOptions}
        </select>
      </div>
      <div class="field">
        <select class="line-project" required>
          <option value="">${L.selectProject}</option>
        </select>
      </div>
      <div class="field">
        <select class="line-invoice">
          <option value="">${L.noInvoice}</option>
        </select>
      </div>
      <div class="field">
        <input class="line-amount" type="number" min="0.01" step="0.01" required placeholder="0.00">
      </div>
      <button class="button ghost small danger line-remove" type="button" aria-label="${t("delete")}">${icon("trash", 15)}</button>
    </div>
  `;
}

function showPage() {
  if (!location.hash.startsWith("#receipts")) return;

  const list = vouchers();

  const rows = list.map((v) => {
    const searchText = (
      receiptCode(v.no) + " " + v.date + " " + v.total + " " + (v.method || "") + " " + accountLabel(v.account) + " " +
      v.lines.map((r) => r.clientName + " " + clientCode({ clientNo: r.clientNo }) + " " + r.projectTitle).join(" ")
    ).toLowerCase();

    return `
      <tr data-search="${escapeHtml(searchText)}">
        <td>
          <strong>${receiptCode(v.no)}</strong>
          <div class="row-main"><small>${dateText(v.date)}</small></div>
        </td>
        <td>${v.lines.map((r) => `<div>${lineText(r)}</div>`).join("")}</td>
        <td>
          ${accountLabel(v.account)}
          <div class="row-main"><small>${escapeHtml(methodNames[v.method] || v.method || "—")}</small></div>
        </td>
        <td class="amount" style="color:#16a34a">${moneyText(v.total)}</td>
        <td>
          <div class="actions">
            <button class="button ghost small" data-action="pdf" data-key="${v.key}">${t("pdf")}</button>
            ${new Set(v.lines.map((r) => r.clientId)).size === 1 ? `<button class="button ghost small" data-action="whatsapp" data-key="${v.key}">${W.button}</button>` : ""}
            <button class="button ghost small danger" data-action="delete" data-key="${v.key}" aria-label="${t("delete")}">${icon("trash", 15)}</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  const table = list.length
    ? `<div class="table-wrap">
         <table class="data-table">
           <thead>
             <tr><th>${L.receipt}</th><th>${L.details}</th><th>${L.account2}</th><th>${L.credit}</th><th>${t("actions")}</th></tr>
           </thead>
           <tbody>${rows}</tbody>
         </table>
       </div>
       <div id="noReceiptMatch" hidden>${empty(L.noMatch, L.noMatchText, "search")}</div>`
    : empty(L.noReceipts, L.noReceiptsText, "receipts");

  const methodOptions = Object.keys(methodNames)
    .map((key) => `<option value="${key}">${methodNames[key]}</option>`)
    .join("");
  const noClients = clients.length === 0;
  const nextCode = receiptCode(nextNumber());

  $("#mainContent").innerHTML = `
    ${heading(L.heading, L.sub)}

    <section class="panel doc-form">
      <div class="doc-title">
        <h2>${L.voucher}</h2>
        <span class="doc-number">${nextCode}</span>
      </div>
      <form id="voucherForm">
        <div class="doc-box">
          <div class="doc-grid">
            <div class="field">
              <label>${L.voucherNumber}</label>
              <input type="text" readonly value="${nextCode}">
            </div>
            <div class="field">
              <label for="voucherDate">${L.date}</label>
              <input id="voucherDate" name="date" type="date" required>
            </div>
            <div class="field">
              <label for="voucherAccount">${L.account}</label>
              <select id="voucherAccount" name="account">
                <option value="Cashbox">${L.cashbox}</option>
                <option value="Bank">${L.bank}</option>
              </select>
            </div>
            <div class="field">
              <label for="voucherMethod">${L.method}</label>
              <select id="voucherMethod" name="method">${methodOptions}</select>
            </div>
            <div class="doc-total-box"><span>${L.totalDebit}</span><strong id="debitTotal">0.00</strong></div>
          </div>
        </div>

        <div class="doc-box">
          <h3>${L.details}</h3>
          <div class="voucher-head">
            <span>${L.client}</span>
            <span>${L.project}</span>
            <span>${L.invoice}</span>
            <span>${L.credit}</span>
            <span></span>
          </div>
          <div id="voucherLines"></div>
          <button class="button" type="button" id="addLine">${icon("plus", 15)} ${L.addLine}</button>
        </div>

        <div class="doc-box">
          <div class="field">
            <label for="voucherNotes">${L.notes}</label>
            <textarea id="voucherNotes" name="notes" rows="2" maxlength="300"></textarea>
          </div>
        </div>

        ${noClients ? `<div class="form-note">${L.needClient}</div>` : ""}
        <div class="form-note error" id="receiptError" hidden></div>

        <div class="doc-actions">
          <button class="button primary" type="submit" ${noClients ? "disabled" : ""}>${icon("check", 15)} ${L.save}</button>
          <button class="button" type="button" id="clearVoucher">${L.clear}</button>
        </div>
      </form>
    </section>

    <section class="panel">
      <div class="list-tools">
        <h2>${L.allReceipts} <span class="count-pill">${number(list.length)}</span></h2>
        <div class="search-wrap">
          ${icon("search", 15)}
          <input class="search-input" id="receiptSearch" type="search" placeholder="${L.searchReceipts}">
        </div>
      </div>
      ${table}
    </section>
  `;

  $("#voucherDate").value = localToday();
  $("#voucherForm").onsubmit = saveVoucher;
  $("#voucherForm").oninput = () => {
    $("#receiptError").hidden = true;
  };
  $("#addLine").onclick = addLine;
  $("#clearVoucher").onclick = showPage;
  $("#receiptSearch").oninput = filterReceipts;

  addLine();

  document.querySelectorAll("button[data-action]").forEach((button) => {
    button.onclick = () => handleAction(button.dataset.action, button.dataset.key);
  });
}

function addLine() {
  const holder = $("#voucherLines");
  holder.insertAdjacentHTML("beforeend", rowHtml());
  wireRow(holder.lastElementChild);
}

function wireRow(row) {
  const clientSelect = row.querySelector(".line-client");
  const projectSelect = row.querySelector(".line-project");
  const invoiceSelect = row.querySelector(".line-invoice");
  const amountInput = row.querySelector(".line-amount");

  clientSelect.onchange = () => {
    const list = projects.filter((p) => p.clientId === clientSelect.value);
    projectSelect.innerHTML =
      `<option value="">${L.selectProject}</option>` +
      list.map((p) => `<option value="${p.id}">${escapeHtml(p.title)}</option>`).join("");
    fillInvoices(row);
  };

  projectSelect.onchange = () => fillInvoices(row);
  invoiceSelect.onchange = () => syncAmount(row);
  amountInput.oninput = recalcTotal;

  row.querySelector(".line-remove").onclick = () => {
    if (document.querySelectorAll(".voucher-line").length > 1) {
      row.remove();
      recalcTotal();
    }
  };
}

function fillInvoices(row) {
  const projectId = row.querySelector(".line-project").value;
  const unpaid = invoices.filter((i) => i.projectId === projectId && i.status !== "Paid");

  row.querySelector(".line-invoice").innerHTML =
    `<option value="">${L.noInvoice}</option>` +
    unpaid.map((i) => `<option value="${i.id}">${invoiceCode(i)} — ${moneyText(invoiceTotal(i))}</option>`).join("");

  syncAmount(row);
}

function syncAmount(row) {
  const invoice = invoices.find((i) => i.id === row.querySelector(".line-invoice").value);
  const amount = row.querySelector(".line-amount");

  if (invoice) {
    amount.value = invoiceTotal(invoice);
    amount.readOnly = true;
  } else {
    if (amount.readOnly) amount.value = "";
    amount.readOnly = false;
  }

  recalcTotal();
}

function recalcTotal() {
  let total = 0;
  document.querySelectorAll(".line-amount").forEach((input) => {
    total += Number(input.value) || 0;
  });
  $("#debitTotal").textContent = total.toFixed(2);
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

async function saveVoucher(event) {
  event.preventDefault();
  const form = event.target;
  if (!form.reportValidity()) return;

  const values = Object.fromEntries(new FormData(form));

  const lines = [...document.querySelectorAll(".voucher-line")].map((row) => ({
    clientId: row.querySelector(".line-client").value,
    projectId: row.querySelector(".line-project").value,
    invoiceId: row.querySelector(".line-invoice").value,
    amount: Number(row.querySelector(".line-amount").value)
  }));

  if (!lines.length || lines.some((line) => !line.clientId || !line.projectId || !(line.amount > 0))) {
    showError(L.needLine);
    return;
  }

  const usedInvoices = lines.filter((line) => line.invoiceId).map((line) => line.invoiceId);
  if (new Set(usedInvoices).size !== usedInvoices.length) {
    showError(L.dupInvoice);
    return;
  }

  const planned = {};
  for (const line of lines) {
    if (line.invoiceId) continue;

    const project = projects.find((p) => p.id === line.projectId);
    planned[line.projectId] = (planned[line.projectId] || 0) + line.amount;

    const remaining = totalOf(project) - paidSoFar(project);
    if (planned[line.projectId] - remaining > 0.001) {
      showError(remaining <= 0 ? L.paidAlready : L.over(moneyText(remaining)));
      return;
    }
  }

  try {
    const receiptNo = nextNumber();

    for (const line of lines) {
      const client = clients.find((c) => c.id === line.clientId);
      const project = projects.find((p) => p.id === line.projectId);
      const invoice = invoices.find((i) => i.id === line.invoiceId);

      await addDoc(collection(db, "receipts"), {
        receiptNo: receiptNo,
        clientId: client.id,
        clientName: client.name,
        clientNo: client.clientNo || 0,
        projectId: project.id,
        projectTitle: project.title,
        invoiceId: invoice ? invoice.id : "",
        invoiceLabel: invoice ? invoiceCode(invoice) : "",
        amount: invoice ? invoiceTotal(invoice) : line.amount,
        date: values.date,
        method: values.method,
        account: values.account,
        notes: values.notes.trim(),
        userId: currentUser.uid
      });

      if (invoice) {
        await updateDoc(doc(db, "invoices", invoice.id), { status: "Paid", method: values.method });
      }
    }

    await refresh();
    showToast(L.added);
  } catch (error) {
    showToast(error.message);
  }
}

async function handleAction(action, key) {
  const v = vouchers().find((x) => x.key === key);

  if (action === "pdf") {
    downloadVoucher(v);
    return;
  }

  if (action === "whatsapp") {
    sendVoucher(v);
    return;
  }

  const linked = v.lines.some((r) => r.invoiceId);
  if (!confirm(linked ? L.deleteLinked : L.deleteOne)) return;

  try {
    for (const r of v.lines) {
      if (r.invoiceId && invoices.some((i) => i.id === r.invoiceId)) {
        await updateDoc(doc(db, "invoices", r.invoiceId), { status: "Unpaid" });
      }
      await deleteDoc(doc(db, "receipts", r.id));
    }
    await refresh();
    showToast(t("deleted"));
  } catch (error) {
    showToast(error.message);
  }
}

function sendVoucher(v) {
    const client = clients.find((c) => c.id === v.lines[0].clientId);
    if (!client) return;
  
    downloadVoucher(v);
  
    const business = profile.businessName || userName(currentUser);
    openWhatsapp(client.phone, W.message(client.name, receiptCode(v.no), moneyText(v.total), v.date, business));
  }
  
  function downloadVoucher(v) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();

  const code = receiptCode(v.no);
  const businessName = profile.businessName || userName(currentUser);
  const contactEmail = profile.email || currentUser.email;

  const clientIds = [...new Set(v.lines.map((r) => r.clientId))];
  const single = clientIds.length === 1 ? clients.find((c) => c.id === clientIds[0]) : null;
  const accountText = v.account === "Bank" ? "Bank" : v.account === "Cashbox" ? "Cashbox" : "-";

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
  pdf.text("Date " + v.date, 190, 30, { align: "right" });

  // Received from / Received by
  pdf.setTextColor(...gray);
  pdf.setFontSize(9);
  pdf.text(single ? "RECEIVED FROM  " + clientCode(single) : "RECEIVED FROM", 20, 62);
  pdf.text("RECEIVED BY", 120, 62);

  pdf.setTextColor(...dark);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(single ? pdf.splitTextToSize(single.name, 80) : "Multiple clients (" + clientIds.length + ")", 20, 71);
  pdf.text(pdf.splitTextToSize(businessName, 70), 120, 71);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(...gray);

  const clientLines = single ? [single.phone, single.email, addressLines(single).join(", ")].filter(Boolean) : ["See the details below"];
  pdf.text(pdf.splitTextToSize(clientLines.join("\n"), 90), 20, 78);

  const fromLines = [];
  if (profile.businessName && profile.ownerName) fromLines.push(profile.ownerName);
  if (profile.phone) fromLines.push(profile.phone);
  fromLines.push(contactEmail);
  pdf.text(fromLines, 120, 78);

  // Detail boxes
  const boxes = [
    ["DATE", v.date || "-", dark],
    ["ACCOUNT (DEBIT)", accountText, dark],
    ["PAYMENT METHOD", v.method || "-", green]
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

  // Details table
  pdf.setFillColor(...dark);
  pdf.rect(20, 132, 170, 10, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("CLIENT", 25, 138.5);
  pdf.text("PROJECT", 80, 138.5);
  pdf.text("REFERENCE", 138, 138.5);
  pdf.text("CREDIT (SAR)", 187, 138.5, { align: "right" });

  let y = 150;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);

  v.lines.forEach((r) => {
    if (y > 235) {
      pdf.addPage();
      y = 25;
    }
    pdf.setTextColor(...dark);
    pdf.text(cut(r.clientName, 26), 25, y);
    pdf.text(cut(r.projectTitle, 30), 80, y);
    pdf.text(r.invoiceLabel || "Advance", 138, y);
    pdf.text(Number(r.amount).toFixed(2), 187, y, { align: "right" });
    pdf.setDrawColor(229, 231, 235);
    pdf.line(20, y + 4, 190, y + 4);
    y += 10;
  });

  // Debit / credit summary
  y += 4;
  if (y > 225) {
    pdf.addPage();
    y = 25;
  }

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...gray);
  pdf.text("Debit: " + accountText, 20, y + 6);
  pdf.text("Credit: client accounts (" + v.lines.length + " line" + (v.lines.length === 1 ? "" : "s") + ")", 20, y + 12);

  pdf.setFillColor(...green);
  pdf.roundedRect(105, y, 85, 20, 3, 3, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("TOTAL RECEIVED", 110, y + 8);
  pdf.setFontSize(13);
  pdf.text(v.total.toFixed(2) + " SAR", 186, y + 15, { align: "right" });
  y += 32;

  // Notes
  if (v.notes) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(...gray);
    pdf.text("NOTES", 20, y);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(...dark);
    const noteLines = pdf.splitTextToSize(v.notes, 170);
    pdf.text(noteLines, 20, y + 8);
    y += 10 + noteLines.length * 5;
  }

  // Signatures
  const sigY = Math.min(Math.max(y + 24, 250), 262);
  pdf.setDrawColor(...gray);
  pdf.line(20, sigY, 85, sigY);
  pdf.line(125, sigY, 190, sigY);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...gray);
  pdf.text("Received by", 20, sigY + 6);
  pdf.text("Client signature", 125, sigY + 6);

  // Footer
  pdf.setDrawColor(229, 231, 235);
  pdf.line(20, 272, 190, 272);
  pdf.text("Thank you for your payment.", 105, 280, { align: "center" });
  pdf.text(businessName, 105, 286, { align: "center" });

  pdf.save(code + ".pdf");
}