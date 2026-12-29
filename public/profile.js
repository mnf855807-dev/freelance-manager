import { db } from "./firebase-config.js";
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  $, lang, icon, escapeHtml, heading, field, showToast,
  emailError, phoneError, normalizePhone
} from "./shell.js";

const text = {
  en: {
    title: "Your business profile",
    subtitle: "This information appears on your PDF invoices.",
    businessName: "Business name",
    businessPlaceholder: "e.g. Mohammed Web Studio",
    ownerName: "Your name",
    ownerPlaceholder: "e.g. Mohammed",
    phone: "Phone",
    email: "Contact email",
    address: "Address",
    addressPlaceholder: "e.g. Jeddah, Saudi Arabia",
    paymentNote: "Payment details",
    paymentPlaceholder: "e.g. Bank name, account name, IBAN",
    logo: "Logo",
    logoHint: "PNG or JPG. It is resized automatically.",
    removeLogo: "Remove logo",
    save: "Save profile",
    saved: "Profile saved.",
    logoError: "Please choose an image file.",
    loadError: "Could not load the profile. Check the Firestore rules.",
    taxTitle: "Tax (VAT)",
    taxEnabled: "Use tax (VAT)",
    taxHint: "When on, invoices get a tax field and clients can have a VAT number.",
    vatNumber: "Company VAT number",
    vatHint: "15 digits, starts and ends with 3",
    taxRate: "Default tax rate (%)",
    vatError: "Please enter a valid VAT number: 15 digits, starting and ending with 3.",
    rateError: "Please enter a tax rate between 0 and 100."
  },
  ar: {
    title: "الملف التجاري",
    subtitle: "تظهر هذه المعلومات في فواتير PDF الخاصة بك.",
    businessName: "اسم النشاط",
    businessPlaceholder: "مثال: استوديو محمد للويب",
    ownerName: "اسمك",
    ownerPlaceholder: "مثال: محمد",
    phone: "الهاتف",
    email: "البريد الإلكتروني للتواصل",
    address: "العنوان",
    addressPlaceholder: "مثال: جدة، المملكة العربية السعودية",
    paymentNote: "تفاصيل الدفع",
    paymentPlaceholder: "مثال: اسم البنك، اسم الحساب، الآيبان",
    logo: "الشعار",
    logoHint: "PNG أو JPG، ويتم تصغيره تلقائياً.",
    removeLogo: "إزالة الشعار",
    save: "حفظ الملف",
    saved: "تم حفظ الملف.",
    logoError: "يرجى اختيار ملف صورة.",
    loadError: "تعذّر تحميل الملف. تحقق من قواعد Firestore.",
    taxTitle: "الضريبة",
    taxEnabled: "استخدام الضريبة (ضريبة القيمة المضافة)",
    taxHint: "عند التفعيل يظهر حقل الضريبة في الفاتورة، وحقل الرقم الضريبي في بيانات العميل.",
    vatNumber: "الرقم الضريبي للشركة",
    vatHint: "15 رقماً، يبدأ وينتهي بالرقم 3",
    taxRate: "نسبة الضريبة الافتراضية (%)",
    vatError: "يرجى إدخال رقم ضريبي صحيح: 15 رقماً يبدأ وينتهي بالرقم 3.",
    rateError: "يرجى إدخال نسبة ضريبة بين 0 و 100."
  }
};
const L = text[lang];

let currentUser;
let profile = {};
let logoData = "";
let logoWidth = 0;
let logoHeight = 0;

export async function show(user) {
  currentUser = user;

  try {
    const snapshot = await getDoc(doc(db, "profiles", user.uid));
    profile = snapshot.exists() ? snapshot.data() : {};
  } catch (error) {
    profile = {};
    showToast(L.loadError);
  }

  logoData = profile.logo || "";
  logoWidth = profile.logoWidth || 0;
  logoHeight = profile.logoHeight || 0;
  showPage();
}

function showPage() {
  if (!location.hash.startsWith("#profile")) return;

  $("#mainContent").innerHTML = `
    ${heading(L.title, L.subtitle)}
    <section class="panel form-panel" style="max-width:560px">
      <form class="form-grid" id="profileForm">
        ${field(L.businessName, "businessName", "text", L.businessPlaceholder, 'maxlength="80"')}
        ${field(L.ownerName, "ownerName", "text", L.ownerPlaceholder, 'maxlength="80"')}
        ${field(L.phone, "phone", "tel", "+966 50 123 4567", 'maxlength="20" inputmode="tel"')}
        ${field(L.email, "email", "email", "you@example.com", 'maxlength="120"')}
        ${field(L.address, "address", "text", L.addressPlaceholder, 'maxlength="150"')}
        <div class="field">
          <label for="paymentNote">${L.paymentNote}</label>
          <textarea id="paymentNote" name="paymentNote" rows="3" maxlength="300" placeholder="${escapeHtml(L.paymentPlaceholder)}"></textarea>
        </div>

        <div class="field tax-box">
          <label class="check-row">
            <input type="checkbox" id="taxEnabled" name="taxEnabled">
            <span>${L.taxEnabled}</span>
          </label>
          <small class="form-note">${L.taxHint}</small>
          <div class="tax-fields" id="taxFields" hidden>
            ${field(L.vatNumber, "vatNumber", "text", "300000000000003", 'maxlength="15" inputmode="numeric"')}
            <small class="form-note">${L.vatHint}</small>
            ${field(L.taxRate, "taxRate", "number", "15", 'min="0" max="100" step="0.01"')}
          </div>
        </div>

        <div class="field">
          <label for="logoFile">${L.logo}</label>
          <div id="logoPreview"></div>
          <input id="logoFile" type="file" accept="image/*">
          <small class="form-note">${L.logoHint}</small>
        </div>
        <button class="button primary" type="submit">${icon("check", 15)} ${L.save}</button>
      </form>
    </section>
  `;

  ["businessName", "ownerName", "phone", "email", "address", "paymentNote"].forEach((key) => {
    $("#" + key).value = profile[key] || "";
  });

  $("#taxEnabled").checked = !!profile.taxEnabled;
  $("#vatNumber").value = profile.vatNumber || "";
  $("#taxRate").value = profile.taxRate != null ? profile.taxRate : 15;
  toggleTaxFields();
  $("#taxEnabled").onchange = toggleTaxFields;

  showLogo();
  $("#logoFile").onchange = chooseLogo;
  $("#profileForm").onsubmit = saveProfile;
}

function toggleTaxFields() {
  $("#taxFields").hidden = !$("#taxEnabled").checked;
}

function showLogo() {
  if (!logoData) {
    $("#logoPreview").innerHTML = "";
    return;
  }

  $("#logoPreview").innerHTML = `
    <img src="${logoData}" alt="" style="max-width:120px;max-height:80px;display:block;margin-bottom:8px">
    <button class="button ghost small" type="button" id="removeLogo">${L.removeLogo}</button>
  `;

  $("#removeLogo").onclick = () => {
    logoData = "";
    logoWidth = 0;
    logoHeight = 0;
    showLogo();
  };
}

function chooseLogo(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    showToast(L.logoError);
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      if (!img.width || !img.height) {
        showToast(L.logoError);
        return;
      }

      const scale = Math.min(1, 300 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);

      logoData = canvas.toDataURL("image/png");
      logoWidth = canvas.width;
      logoHeight = canvas.height;
      showLogo();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

async function saveProfile(event) {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.target));

  if (values.phone.trim() && phoneError(values.phone)) {
    showToast(phoneError(values.phone));
    return;
  }

  if (values.email.trim() && emailError(values.email)) {
    showToast(emailError(values.email));
    return;
  }

  const taxEnabled = values.taxEnabled === "on";
  const vatNumber = normalizePhone(values.vatNumber || "");
  const taxRate = values.taxRate === "" ? 15 : Number(values.taxRate);

  if (taxEnabled) {
    if (!/^3\d{13}3$/.test(vatNumber)) {
      showToast(L.vatError);
      return;
    }
    if (!(taxRate >= 0 && taxRate <= 100)) {
      showToast(L.rateError);
      return;
    }
  }

  const data = {
    businessName: values.businessName.trim(),
    ownerName: values.ownerName.trim(),
    phone: normalizePhone(values.phone),
    email: values.email.trim(),
    address: values.address.trim(),
    paymentNote: values.paymentNote.trim(),
    taxEnabled: taxEnabled,
    vatNumber: vatNumber,
    taxRate: taxRate,
    logo: logoData,
    logoWidth: logoWidth,
    logoHeight: logoHeight,
    userId: currentUser.uid
  };

  try {
    await setDoc(doc(db, "profiles", currentUser.uid), data);
    profile = data;
    showToast(L.saved);
  } catch (error) {
    showToast(error.message);
  }
}