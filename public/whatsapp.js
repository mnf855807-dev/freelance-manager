import { lang, showToast } from "./shell.js";

// Turns a saved phone number into the digits WhatsApp needs (country code, no +)
export function waNumber(phone) {
  const raw = String(phone || "").trim();
  const digits = raw.replace(/\D/g, "");

  if (!digits) return "";
  if (raw.startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return "966" + digits.slice(1);
  return digits;
}

export function openWhatsapp(phone, message) {
  const number = waNumber(phone);

  if (number.length < 9) {
    showToast(lang === "ar" ? "يرجى إضافة رقم جوال صحيح للعميل أولاً." : "Please add a valid phone number for the client first.");
    return;
  }

  window.open("https://wa.me/" + number + "?text=" + encodeURIComponent(message), "_blank");

  showToast(lang === "ar" ? "تم تحميل ملف PDF. أرفقه في محادثة واتساب." : "PDF downloaded. Attach it in the WhatsApp chat.");
}