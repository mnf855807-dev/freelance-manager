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
  $, t, lang, icon, escapeHtml, number, empty, heading, field, showToast,
  emailError, phoneError, normalizePhone, readAddress, addressLabels
} from "./shell.js";
import { clientCode, numberClients, nextClientNo } from "./numbers.js";

const text = {
  en: {
    vatNumber: "VAT number",
    vatHint: "Optional. If you enter a VAT number, the national address is required.",
    vatError: "Please enter a valid VAT number: 15 digits, starting and ending with 3.",
    addressRequired: "Please complete the national address (building number, street, district, city, postal code and additional number) when a VAT number is entered.",
    vatShort: "VAT"
  },
  ar: {
    vatNumber: "الرقم الضريبي",
    vatHint: "اختياري. عند إدخال الرقم الضريبي يصبح العنوان الوطني إجبارياً.",
    vatError: "يرجى إدخال رقم ضريبي صحيح: 15 رقماً يبدأ وينتهي بالرقم 3.",
    addressRequired: "يرجى إكمال العنوان الوطني (رقم المبنى، الشارع، الحي، المدينة، الرمز البريدي والرقم الإضافي) عند إدخال الرقم الضريبي.",
    vatShort: "الرقم الضريبي"
  }
};
const L = text[lang];

let currentUser;
let clients = [];
let editingId = null;
let taxEnabled = false;

export async function show(user) {
  currentUser = user;
  editingId = null;

  try {
    const profileSnap = await getDoc(doc(db, "profiles", user.uid));
    taxEnabled = profileSnap.exists() && !!profileSnap.data().taxEnabled;
  } catch (error) {
    taxEnabled = false;
  }

  await loadClients();
}

async function loadClients() {
  const q = query(collection(db, "clients"), where("userId", "==", currentUser.uid));
  const snapshot = await getDocs(q);
  clients = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  await numberClients(clients);
  clients.sort((a, b) => a.name.localeCompare(b.name));
  showPage();
}

function showPage() {
  if (!location.hash.startsWith("#clients")) return;

  const editing = clients.find((c) => c.id === editingId);
  const value = (key) => (editing ? 'value="' + escapeHtml(editing[key] || "") + '"' : "");

  const rows = clients.map((c) => `
    <tr data-search="${escapeHtml((c.name + " " + c.phone + " " + c.email + " " + clientCode(c) + " " + (c.vatNumber || "")).toLowerCase())}">
      <td>
        <div class="table-project">
          <span class="project-symbol">${escapeHtml(c.name.charAt(0).toUpperCase())}</span>
          <div>
            <a class="client-link" href="#client/${c.id}"><strong>${escapeHtml(c.name)}</strong></a>
            <div class="row-main"><small>${clientCode(c)}${c.vatNumber ? " · " + L.vatShort + " " + escapeHtml(c.vatNumber) : ""}</small></div>
          </div>
        </div>
      </td>
      <td dir="auto">${escapeHtml(c.phone)}</td>
      <td dir="auto">${escapeHtml(c.email)}</td>
      <td>
        <div class="actions">
          <button class="button ghost small" data-action="edit" data-id="${c.id}">${t("edit")}</button>
          <button class="button ghost small danger" data-action="delete" data-id="${c.id}" aria-label="${t("delete")}">${icon("trash", 15)}</button>
        </div>
      </td>
    </tr>
  `).join("");

  const list = clients.length
    ? `<div class="table-wrap">
         <table class="data-table">
           <thead><tr><th>${t("fullName")}</th><th>${t("phone")}</th><th>${t("email")}</th><th>${t("actions")}</th></tr></thead>
           <tbody>${rows}</tbody>
         </table>
       </div>
       <div id="noSearchResults" hidden>${empty("noResults", "noResultsText", "search")}</div>`
    : empty("noClients", "noClientsText", "clients");

  const vatField = taxEnabled
    ? `${field(L.vatNumber, "vatNumber", "text", "300000000000003", 'maxlength="15" inputmode="numeric" ' + value("vatNumber"))}
       <small class="form-note">${L.vatHint}</small>`
    : "";

  $("#mainContent").innerHTML = `
    ${heading(t("clientsHeading"), t("clientsSub"))}
    <div class="page-layout">
      <section class="panel">
        <div class="list-tools">
          <h2>${t("allClients")} <span class="count-pill">${number(clients.length)}</span></h2>
          <div class="search-wrap">
            ${icon("search", 15)}
            <input class="search-input" id="clientSearch" type="search" placeholder="${t("searchClients")}">
          </div>
        </div>
        ${list}
      </section>
      <aside class="panel form-panel">
        <h2>${editing ? t("editClient") : t("addClient")}</h2>
        <p>${t("addClientSub")}</p>
        <form class="form-grid" id="clientForm">
          ${field("fullName", "name", "text", t("namePlaceholder"), 'required maxlength="100" ' + value("name"))}
          ${field("phone", "phone", "tel", "0501234567", 'required maxlength="20" inputmode="tel" ' + value("phone"))}
          ${field("email", "email", "email", t("emailPlaceholder"), 'required maxlength="120" ' + value("email"))}
          ${vatField}
          ${addressBox(editing)}
          <button class="button primary" type="submit">${icon(editing ? "check" : "plus", 15)} ${editing ? t("saveChanges") : t("saveClient")}</button>
          ${editing ? `<button class="button" type="button" id="cancelEdit">${t("cancel")}</button>` : ""}
        </form>
      </aside>
    </div>
  `;

  $("#clientSearch").oninput = filterClients;
  $("#clientForm").onsubmit = saveClient;

  if (taxEnabled) {
    $("#vatNumber").oninput = syncVatAddress;
    syncVatAddress();
  }

  if (editing) {
    $("#cancelEdit").onclick = () => {
      editingId = null;
      showPage();
    };
  }

  document.querySelectorAll("button[data-action]").forEach((button) => {
    button.onclick = () => handleAction(button.dataset.action, button.dataset.id);
  });
}

function syncVatAddress() {
  const needed = $("#vatNumber").value.trim() !== "";

  ["building", "street", "district", "city", "postal", "additional"].forEach((id) => {
    $("#" + id).required = needed;
  });

  if (needed) document.querySelector(".address-box").open = true;
}

async function handleAction(action, id) {
  if (action === "edit") {
    editingId = id;
    showPage();
    $("#clientForm").scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  if (!confirm(t("deleteConfirm"))) return;
  await deleteDoc(doc(db, "clients", id));
  if (editingId === id) editingId = null;
  await loadClients();
  showToast(t("deleted"));
}

function filterClients() {
  const textValue = $("#clientSearch").value.trim().toLowerCase();
  let visible = 0;

  document.querySelectorAll("tr[data-search]").forEach((row) => {
    const match = row.dataset.search.includes(textValue);
    row.hidden = !match;
    if (match) visible++;
  });

  const none = $("#noSearchResults");
  if (none) none.hidden = visible !== 0;
}

async function saveClient(event) {
  event.preventDefault();
  const form = event.target;
  if (!form.reportValidity()) return;

  const values = Object.fromEntries(new FormData(form));

  const phoneProblem = phoneError(values.phone);
  if (phoneProblem) {
    showToast(phoneProblem);
    return;
  }

  const emailProblem = emailError(values.email);
  if (emailProblem) {
    showToast(emailProblem);
    return;
  }

  const { address, error: addressProblem } = readAddress(values);
  if (addressProblem) {
    showToast(addressProblem);
    return;
  }

  const editing = clients.find((c) => c.id === editingId);

  let vatNumber = editing ? editing.vatNumber || "" : "";
  if (taxEnabled) {
    vatNumber = normalizePhone(values.vatNumber || "");

    if (vatNumber && !/^3\d{13}3$/.test(vatNumber)) {
      showToast(L.vatError);
      return;
    }

    const complete = ["building", "street", "district", "city", "postal", "additional"].every((key) => address[key]);
    if (vatNumber && !complete) {
      showToast(L.addressRequired);
      return;
    }
  }

  const data = {
    name: values.name.trim(),
    phone: normalizePhone(values.phone),
    email: values.email.trim(),
    vatNumber: vatNumber,
    address: address
  };

  if (editingId) {
    await updateClient(editingId, data);
    editingId = null;
    await loadClients();
    showToast(t("updated"));
    return;
  }

  await addDoc(collection(db, "clients"), { ...data, clientNo: nextClientNo(clients), userId: currentUser.uid });
  await loadClients();
  showToast(t("addedClient"));
}

async function updateClient(id, data) {
  await updateDoc(doc(db, "clients", id), data);

  // Keep the client name in their projects and invoices up to date
  const projectSnap = await getDocs(query(collection(db, "projects"), where("userId", "==", currentUser.uid)));
  const invoiceSnap = await getDocs(query(collection(db, "invoices"), where("userId", "==", currentUser.uid)));
  const projects = projectSnap.docs.filter((d) => d.data().clientId === id);

  for (const p of projects) {
    await updateDoc(doc(db, "projects", p.id), { clientName: data.name });

    const label = p.data().title + " (" + data.name + ")";
    const projectInvoices = invoiceSnap.docs.filter((d) => d.data().projectId === p.id);
    for (const i of projectInvoices) {
      await updateDoc(doc(db, "invoices", i.id), { projectTitle: label });
    }
  }
}

function addressBox(editing) {
  const address = (editing && editing.address) || {};
  const AL = addressLabels;
  const value = (key) => 'value="' + escapeHtml(address[key] || "") + '"';
  const filled = Object.values(address).some(Boolean);

  return `
    <details class="address-box" ${filled ? "open" : ""}>
      <summary>${AL.title} (${AL.optional})</summary>
      <div class="form-grid">
        ${field(AL.building, "building", "text", "1234", 'maxlength="4" inputmode="numeric" ' + value("building"))}
        ${field(AL.street, "street", "text", "", 'maxlength="80" ' + value("street"))}
        ${field(AL.district, "district", "text", "", 'maxlength="60" ' + value("district"))}
        ${field(AL.city, "city", "text", "", 'maxlength="60" ' + value("city"))}
        ${field(AL.postal, "postal", "text", "12345", 'maxlength="5" inputmode="numeric" ' + value("postal"))}
        ${field(AL.additional, "additional", "text", "1234", 'maxlength="4" inputmode="numeric" ' + value("additional"))}
        ${field(AL.short, "short", "text", "RRRD2929", 'maxlength="8" ' + value("short"))}
      </div>
    </details>
  `;
}