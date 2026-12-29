export function buildLedger(projects, invoices, receipts) {
    const ids = projects.map((p) => p.id);
    const rows = [];
  
    invoices.filter((i) => ids.includes(i.projectId)).forEach((inv) => {
      const project = projects.find((p) => p.id === inv.projectId);
      const ref = "INV-" + inv.id.slice(0, 4).toUpperCase();
      const title = project ? project.title : inv.projectTitle;
      const total = inv.total != null ? Number(inv.total) : Number(inv.amount);
      const date = inv.issueDate || inv.dueDate || "";
  
      rows.push({ date, order: 0, ref, kind: "invoice", description: title, debit: total, credit: 0 });
  
      // An invoice marked paid by hand (no receipt) counts as a payment
      if (inv.status === "Paid" && !receipts.some((r) => r.invoiceId === inv.id)) {
        rows.push({ date, order: 1, ref, kind: "payment", description: title, debit: 0, credit: total });
      }
    });
  
    receipts.filter((r) => ids.includes(r.projectId)).forEach((r) => {
      rows.push({
        date: r.date || "",
        order: 1,
        ref: "RV-" + String(r.receiptNo || 0).padStart(4, "0"),
        kind: "receipt",
        description: r.projectTitle,
        debit: 0,
        credit: Number(r.amount)
      });
    });
  
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order || a.ref.localeCompare(b.ref));
  
    let balance = 0;
    rows.forEach((row) => {
      balance += row.debit - row.credit;
      row.balance = balance;
    });
  
    return {
      rows,
      debit: rows.reduce((total, r) => total + r.debit, 0),
      credit: rows.reduce((total, r) => total + r.credit, 0),
      balance
    };
  }