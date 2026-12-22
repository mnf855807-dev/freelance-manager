import { db } from "./firebase-config.js";
import { doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export function clientCode(client) {
  return client.clientNo ? "CL-" + String(client.clientNo).padStart(4, "0") : "";
}

export function nextClientNo(clients) {
  return Math.max(0, ...clients.map((c) => c.clientNo || 0)) + 1;
}

export async function numberClients(clients) {
  let next = nextClientNo(clients);
  const missing = clients.filter((c) => !c.clientNo).sort((a, b) => a.name.localeCompare(b.name));

  for (const c of missing) {
    c.clientNo = next++;
    await updateDoc(doc(db, "clients", c.id), { clientNo: c.clientNo });
  }
}