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
  heading, field, selectField, showToast, userName, addressLines
} from "./shell.js";

const text = {
  en: {
    heading: "Plan the cost before you start.",
    sub: "Send a clear quote and get approval first.",
    allQuotes: "All quotes",
    quote: "Quote",
    addQuote: "Create a quote",
    editQuote: "Edit quote",
    quoteSub: "List the costs for the client.",
    quoteTitle: "Quote title",
    titlePlaceholder: "e.g. Restaurant website",
    validUntil: "Valid until",
    notes: "Notes",
    items: "Cost items",
    itemDescription: "Description",
    itemPlaceholder: "e.g. Design (3 pages)",
    itemAmount: "Amount (SAR)",
    addItem: "Add item",
    noItems: "No items yet.",
    total: "Total",
    saveQuote: "Create quote",
    needItem: "Add at least one cost item.",
    added: "Quote created.",
    convert: "Create project",
    convertConfirm: "Create a project from this quote?",
    converted: "Project created. Set its real deadline on the Projects page.",
    viewProject: "View project",
    noQuotes: "No quotes yet",
    noQuotesText: "Create your first quote before starting a project.",
    statuses: { Draft: "Draft", Sent: "Sent", Accepted: "Accepted", Rejected: "Rejected" }
  },
  ar: {
    heading: "خطط للتكلفة قبل أن تبدأ.",
    sub: "أرسل عرض سعر واضحاً واحصل على الموافقة أولاً.",
    allQuotes: "كل عروض الأسعار",
    quote: "عرض السعر",
    addQuote: "إنشاء عرض سعر",
    editQuote: "تعديل عرض السعر",
    quoteSub: "اذكر التكاليف للعميل.",
    quoteTitle: "عنوان العرض",
    titlePlaceholder: "مثال: موقع مطعم",
    validUntil: "صالح حتى",
    notes: "ملاحظات",
    items: "بنود التكلفة",
    itemDescription: "الوصف",
    itemPlaceholder: "مثال: التصميم (3 صفحات)",
    itemAmount: "المبلغ (ر.س)",
    addItem: "إضافة بند",
    noItems: "لا توجد بنود بعد.",
    total: "الإجمالي",
    saveQuote: "إنشاء العرض",
    needItem: "أضف بنداً واحداً على الأقل.",
    added: "تم إنشاء عرض السعر.",
    convert: "إنشاء مشروع",
    convertConfirm: "هل تريد إنشاء مشروع من هذا العرض؟",
    converted: "تم إنشاء المشروع. حدّد موعده الحقيقي من صفحة المشاريع.",
    viewProject: "عرض المشروع",
    noQuotes: "لا توجد عروض أسعار بعد",
    noQuotesText: "أنشئ أول عرض سعر قبل بدء المشروع.",
    statuses: { Draft: "مسودة", Sent: "مرسل", Accepted: "مقبول", Rejected: "مرفوض" }
  }
};
const L = text[lang];

const statusClass = { Draft: "notstarted", Sent: "progress", Accepted: "done", Rejected: "unpaid" };

let currentUser;
let clients = [];
let quotes = [];
let profile = {};
let editingId = null;
let draftItems = [];

export async function show(user) {
  currentUser = user;
  editingId = null;
  draftItems = [];

  const [clientSnap, quoteSnap, profileSnap] = await Promise.all([
    getDocs(query(collection(db, "clients"), where("userId", "==", user.uid))),
    getDocs(query(collection(db, "quotes"), where("userId", "==", user.uid))),
    getDoc(doc(db, "profiles", user.uid)).catch(() => null)
  ]);

  clients = clientSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  quotes = quoteSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  quotes.sort((a, b) => (b.issued || "").localeCompare(a.issued || ""));
  profile = profileSnap && profileSnap.exists() ? profileSnap.data() : {};

  showPage();
}

async function loadQuotes() {
  const snapshot = await getDocs(query(collection(db, "quotes"), where("userId", "==", currentUser.uid)));
  quotes = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  quotes.sort((a, b) => (b.issued || "").localeCompare(a.issued || ""));
  showPage();
}

function localDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function sumItems(items) {
  return items.reduce((total, item) => total + Number(item.amount), 0);
}

function showPage() {
  if (!location.hash.startsWith("#quotes")) return;

  const editing = quotes.find((q) => q.id === editingId);

  const rows = quotes.map((q, i) => `
    <tr>
      <td>
        <div class="table-project">
          <span class="project-symbol ${i % 3 === 1 ? "blue" : i % 3 === 2 ? "amber" : ""}">${icon("file", 15)}</span>
          <div>
            <strong>${escapeHtml(q.title)}</strong>
            <div class="row-main"><small>#QUO-${escapeHtml(q.id.slice(0, 4).toUpperCase())}</small></div>
          </div>
        </div>
      </td>
      <td>${escapeHtml(q.clientName)}</td>
      <td class="amount">${moneyText(q.total)}</td>
      <td>${dateText(q.validUntil)}</td>
      <td>
        <span class="badge ${statusClass[q.status]}">${L.statuses[q.status]}</span>
        ${q.projectId ? `<div class="row-main"><small><a class="client-link" href="#projects/${q.projectId}">${L.viewProject}</a></small></div>` : ""}
      </td>
      <td>
        <div class="actions">
          <button class="button ghost small" data-action="pdf" data-id="${q.id}">${t("pdf")}</button>
          ${q.status === "Accepted" && !q.projectId ? `<button class="button ghost small" data-action="convert" data-id="${q.id}">${L.convert}</button>` : ""}
          <button class="button ghost small" data-action="edit" data-id="${q.id}">${t("edit")}</button>
          <button class="button ghost small danger" data-action="delete" data-id="${q.id}" aria-label="${t("delete")}">${icon("trash", 15)}</button>
        </div>
      </td>
    </tr>
  `).join("");

  const list = quotes.length
    ? `<div class="table-wrap">
         <table class="data-table">
           <thead>
             <tr><th>${L.quote}</th><th>${t("client")}</th><th>${L.total}</th><th>${L.validUntil}</th><th>${t("status")}</th><th>${t("actions")}</th></tr>
           </thead>
           <tbody>${rows}</tbody>
         </table>
       </div>`
    : empty(L.noQuotes, L.noQuotesText, "quotes");

  const clientOptions = clients.map((c) => ({ value: c.id, label: c.name }));
  const noClients = clients.length === 0;
  const statusOptions = Object.keys(L.statuses).map((key) => `<option value="${key}">${L.statuses[key]}</option>`).join("");

  $("#mainContent").innerHTML = `
    ${heading(L.heading, L.sub)}
    <div class="page-layout">
      <section class="panel">
        <div class="list-tools">
          <h2>${L.allQuotes} <span class="count-pill">${number(quotes.length)}</span></h2>
        </div>
        ${list}
      </section>
      <aside class="panel form-panel">
        <h2>${editing ? L.editQuote : L.addQuote}</h2>
        <p>${L.quoteSub}</p>
        <form class="form-grid" id="quoteForm">
          ${selectField("client", "clientId", clientOptions, "selectClient")}
          ${field(L.quoteTitle, "title", "text", L.titlePlaceholder, 'required maxlength="100"')}
          ${field(L.validUntil, "validUntil", "date", "", "required")}
          <div class="field">
            <label for="quoteStatus">${t("status")}</label>
            <select id="quoteStatus" name="status">${statusOptions}</select>
          </div>
          <div class="field">
            <label for="notes">${L.notes}</label>
            <textarea id="notes" name="notes" rows="3" maxlength="400"></textarea>
          </div>
          <div class="extras" style="grid-column:1/-1">
            <h3>${L.items}</h3>
            <div id="itemList"></div>
            <div class="extra-total"><span>${L.total}</span><span id="itemTotal"></span></div>
            <div class="extra-form">
              ${field(L.itemDescription, "itemDescription", "text", L.itemPlaceholder, 'maxlength="100"')}
              ${field(L.itemAmount, "itemAmount", "number", "0.00", 'min="0" step="0.01"')}
              <button class="button" type="button" id="addItem">${icon("plus", 15)} ${L.addItem}</button>
            </div>
          </div>
          ${noClients ? `<div class="form-note">${t("needClient")}</div>` : ""}
          <div class="form-note error" id="quoteError" hidden></div>
          <button class="button primary" type="submit" ${noClients ? "disabled" : ""}>${icon(editing ? "check" : "plus", 15)} ${editing ? t("saveChanges") : L.saveQuote}</button>
          ${editing ? `<button class="button" type="button" id="cancelEdit">${t("cancel")}</button>` : ""}
        </form>
      </aside>
    </div>
  `;

  $("#quoteForm").onsubmit = saveQuote;
  $("#quoteForm").oninput = () => {
    $("#quoteError").hidden = true;
  };
  $("#addItem").onclick = addItem;

  ["itemDescription", "itemAmount"].forEach((id) => {
    $("#" + id).onkeydown = (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addItem();
      }
    };
  });

  if (editing) {
    $("#clientId").value = editing.clientId;
    $("#title").value = editing.title;
    $("#validUntil").value = editing.validUntil;
    $("#quoteStatus").value = editing.status;
    $("#notes").value = editing.notes || "";
    $("#cancelEdit").onclick = () => {
      editingId = null;
      draftItems = [];
      showPage();
    };
  }

  renderItems();

  document.querySelectorAll("button[data-action]").forEach((button) => {
    button.onclick = () => handleAction(button.dataset.action, button.dataset.id);
  });
}

function renderItems() {
  $("#itemList").innerHTML = draftItems.length
    ? draftItems.map((item, i) => `
        <div class="extra-row">
          <span>${escapeHtml(item.description)}</span>
          <span>${moneyText(item.amount)}</span>
          <button class="button ghost small danger" type="button" data-item="${i}" aria-label="${t("delete")}">${icon("trash", 14)}</button>
        </div>
      `).join("")
    : `<p class="form-note">${L.noItems}</p>`;

  $("#itemTotal").textContent = moneyText(sumItems(draftItems));

  document.querySelectorAll("button[data-item]").forEach((button) => {
    button.onclick = () => {
      draftItems.splice(Number(button.dataset.item), 1);
      renderItems();
    };
  });
}

function addItem() {
  const description = $("#itemDescription").value.trim();
  const amount = Number($("#itemAmount").value);

  if (!description || !(amount > 0)) {
    showToast(t("error"));
    return;
  }

  draftItems.push({ description, amount });
  $("#itemDescription").value = "";
  $("#itemAmount").value = "";
  $("#quoteError").hidden = true;
  renderItems();
  $("#itemDescription").focus();
}

async function handleAction(action, id) {
  const q = quotes.find((x) => x.id === id);

  if (action === "pdf") {
    downloadQuote(q);
    return;
  }

  if (action === "edit") {
    editingId = id;
    draftItems = (q.items || []).map((item) => ({ ...item }));
    showPage();
    $("#quoteForm").scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  if (action === "convert") {
    if (!confirm(L.convertConfirm)) return;
    await convertQuote(q);
    return;
  }

  if (!confirm(t("deleteConfirm"))) return;
  await deleteDoc(doc(db, "quotes", id));
  if (editingId === id) {
    editingId = null;
    draftItems = [];
  }
  await loadQuotes();
  showToast(t("deleted"));
}

async function saveQuote(event) {
  event.preventDefault();
  const form = event.target;
  if (!form.reportValidity()) return;

  if (draftItems.length === 0) {
    const box = $("#quoteError");
    box.textContent = L.needItem;
    box.hidden = false;
    return;
  }

  const values = Object.fromEntries(new FormData(form));
  const client = clients.find((c) => c.id === values.clientId);

  const data = {
    clientId: values.clientId,
    clientName: client.name,
    title: values.title.trim(),
    validUntil: values.validUntil,
    status: values.status,
    notes: values.notes.trim(),
    items: draftItems,
    total: sumItems(draftItems)
  };

  try {
    if (editingId) {
      await updateDoc(doc(db, "quotes", editingId), data);
      editingId = null;
      draftItems = [];
      await loadQuotes();
      showToast(t("updated"));
      return;
    }

    await addDoc(collection(db, "quotes"), { ...data, issued: localDate(), userId: currentUser.uid });
    draftItems = [];
    await loadQuotes();
    showToast(L.added);
  } catch (error) {
    showToast(error.message);
  }
}

async function convertQuote(q) {
  try {
    const ref = await addDoc(collection(db, "projects"), {
      clientId: q.clientId,
      clientName: q.clientName,
      title: q.title,
      price: q.total,
      deadline: localDate(30),
      status: "Not started",
      progress: 0,
      userId: currentUser.uid
    });
    await updateDoc(doc(db, "quotes", q.id), { projectId: ref.id });
    await loadQuotes();
    showToast(L.converted);
  } catch (error) {
    showToast(error.message);
  }
}

function downloadQuote(q) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();

  const client = clients.find((c) => c.id === q.clientId);
  const quoteNo = "QUO-" + q.id.slice(0, 6).toUpperCase();
  const businessName = profile.businessName || userName(currentUser);
  const contactEmail = profile.email || currentUser.email;

  const purple = [98, 91, 246];
  const dark = [31, 36, 51];
  const gray = [120, 128, 145];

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
  pdf.text("QUOTATION", titleX, 28);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text("#" + quoteNo, 190, 22, { align: "right" });
  pdf.text("Issued " + (q.issued || localDate()), 190, 30, { align: "right" });

  // Prepared for / From
  pdf.setTextColor(...gray);
  pdf.setFontSize(9);
  pdf.text("PREPARED FOR", 20, 62);
  pdf.text("FROM", 120, 62);

  pdf.setTextColor(...dark);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(client ? client.name : q.clientName, 20, 71);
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
  if (profile.address) fromLines.push(...pdf.splitTextToSize(profile.address, 70));
  pdf.text(fromLines, 120, 78);

  // Date boxes
  const boxes = [
    ["ISSUE DATE", q.issued || localDate()],
    ["VALID UNTIL", q.validUntil || "-"]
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
    pdf.setFontSize(12);
    pdf.setTextColor(...dark);
    pdf.text(box[1], x + 5, 112);
  });

  // Project title
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...gray);
  pdf.text("PROJECT", 20, 130);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.setTextColor(...dark);
  pdf.text(pdf.splitTextToSize(q.title, 170), 20, 138);

  // Items table
  let y = 148;
  pdf.setFillColor(...dark);
  pdf.rect(20, y, 170, 10, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("DESCRIPTION", 25, y + 6.5);
  pdf.text("AMOUNT", 185, y + 6.5, { align: "right" });
  y += 20;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  (q.items || []).forEach((item) => {
    const lines = pdf.splitTextToSize(item.description, 120);
    if (y + lines.length * 6 > 262) {
      pdf.addPage();
      y = 25;
    }
    pdf.setTextColor(...dark);
    pdf.text(lines, 25, y);
    pdf.text(Number(item.amount).toFixed(2) + " SAR", 185, y, { align: "right" });
    y += lines.length * 6 + 3;
    pdf.setDrawColor(229, 231, 235);
    pdf.line(20, y - 2, 190, y - 2);
    y += 4;
  });

  // Total
  if (y > 240) {
    pdf.addPage();
    y = 25;
  }
  y += 4;
  pdf.setFillColor(...purple);
  pdf.roundedRect(125, y, 65, 16, 3, 3, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("TOTAL", 130, y + 10);
  pdf.setFontSize(12);
  pdf.text(Number(q.total).toFixed(2) + " SAR", 186, y + 10, { align: "right" });
  y += 28;

  // Notes
  if (q.notes) {
    if (y > 245) {
      pdf.addPage();
      y = 25;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(...gray);
    pdf.text("NOTES", 20, y);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(...dark);
    pdf.text(pdf.splitTextToSize(q.notes, 170), 20, y + 8);
  }

  // Footer
  pdf.setDrawColor(229, 231, 235);
  pdf.line(20, 272, 190, 272);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...gray);
  pdf.text("This quotation is valid until " + (q.validUntil || "-") + ".", 105, 280, { align: "center" });
  pdf.text(businessName, 105, 286, { align: "center" });

  pdf.save(quoteNo + ".pdf");
}