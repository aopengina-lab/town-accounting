const STORAGE_KEY = "town_accounting_v1";

const CATEGORIES = [
  { name: "会費収入", type: "income", budget: 0 },
  { name: "補助金・その他収入", type: "income", budget: 0 },
  { name: "消耗品費", type: "expense", budget: 30000 },
  { name: "光熱費", type: "expense", budget: 50000 },
  { name: "集会・行事費", type: "expense", budget: 40000 },
  { name: "修繕・備品費", type: "expense", budget: 25000 },
  { name: "事務・通信費", type: "expense", budget: 15000 },
];

const DEFAULT_STATE = {
  meta: { orgName: "町内会", fiscalYear: "2027年度" },
  entries: [],
};

const SAMPLE_ENTRIES = [
  { id: "s1", type: "income", date: "2027-01-10", amount: 150000, category: "会費収入", memo: "班別会費まとめ" },
  { id: "s2", type: "expense", date: "2027-01-15", amount: 3480, category: "消耗品費", memo: "公園清掃ごみ袋" },
  { id: "s3", type: "expense", date: "2027-01-22", amount: 6120, category: "光熱費", memo: "集会所電気代" },
  { id: "s4", type: "expense", date: "2027-02-05", amount: 11800, category: "集会・行事費", memo: "防災訓練お茶代" },
];

let state = loadState();

const $ = (id) => document.getElementById(id);
const fmtYen = (n) => "¥" + Number(n || 0).toLocaleString("ja-JP");

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      meta: { ...DEFAULT_STATE.meta, ...(parsed.meta || {}) },
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("is-visible");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("is-visible"), 2000);
}

function fillCategorySelect(type) {
  const select = $("entryCategory");
  const filtered = CATEGORIES.filter((c) => c.type === type);
  select.innerHTML = filtered.map((c) => `<option value="${c.name}">${c.name}</option>`).join("");
}

function openForm(type) {
  $("entryType").value = type;
  $("formTitle").textContent = type === "income" ? "収入を記録" : "支出を記録";
  $("entryDate").value = new Date().toISOString().slice(0, 10);
  $("entryAmount").value = "";
  $("entryMemo").value = "";
  fillCategorySelect(type);
  const form = $("entryForm");
  form.classList.remove("hidden");
  form.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderAll() {
  const income = state.entries.filter((e) => e.type === "income").reduce((s, e) => s + e.amount, 0);
  const expense = state.entries.filter((e) => e.type === "expense").reduce((s, e) => s + e.amount, 0);
  const balance = income - expense;

  $("orgSubtitle").textContent = `${state.meta.fiscalYear}・${state.meta.orgName}`;
  $("orgNameInput").value = state.meta.orgName;
  $("fiscalYearInput").value = state.meta.fiscalYear;

  $("balanceValue").textContent = fmtYen(balance);
  $("incomeTotal").textContent = fmtYen(income);
  $("expenseTotal").textContent = fmtYen(expense);

  $("aiPromptText").value =
    "以下の町内会レシート内容（個人情報除外済み）を「日付,区分(収入/支出),費目,金額,内容」の表に整理してください。\n" +
    "費目は[会費収入, 補助金・その他収入, 消耗品費, 光熱費, 集会・行事費, 修繕・備品費, 事務・通信費]から選んでください。";

  const sorted = [...state.entries].sort((a, b) => b.date.localeCompare(a.date));
  $("recentList").innerHTML = sorted.length
    ? sorted
        .slice(0, 20)
        .map(
          (e) => `
        <li class="entry-item">
          <div>
            <div><strong>${escapeHtml(e.memo || e.category)}</strong></div>
            <div class="entry-meta">${e.date} ・ ${escapeHtml(e.category)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="entry-amount ${e.type === "income" ? "amount-income" : "amount-expense"}">
              ${e.type === "income" ? "+" : "-"}${fmtYen(e.amount)}
            </span>
            <button class="ghost-btn" type="button" data-del="${e.id}">削除</button>
          </div>
        </li>`
        )
        .join("")
    : `<li class="entry-item"><span class="entry-meta">まだ記録がありません。上のボタンから追加してください。</span></li>`;

  const expCats = CATEGORIES.filter((c) => c.type === "expense");
  $("categorySummary").innerHTML = expCats
    .map((c) => {
      const used = state.entries
        .filter((e) => e.type === "expense" && e.category === c.name)
        .reduce((s, e) => s + e.amount, 0);
      const pct = c.budget > 0 ? Math.min(100, Math.round((used / c.budget) * 100)) : 0;
      const isOver = c.budget > 0 && used > c.budget;
      return `
        <div class="summary-row">
          <div class="summary-head">
            <span>${c.name}</span>
            <span>${fmtYen(used)} / 予算 ${fmtYen(c.budget)}</span>
          </div>
          <div class="bar-bg">
            <div class="bar-fill ${isOver ? "is-over" : ""}" style="width:${pct}%"></div>
          </div>
        </div>`;
    })
    .join("");

  // Excel風シートの描画
  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, "/");
  $("sheetTitle").textContent = `${state.meta.fiscalYear} ${state.meta.orgName} 収支報告書`;
  $("sheetOrg").textContent = `団体名：${state.meta.orgName}`;
  $("sheetDate").textContent = `作成日：${todayStr}`;

  $("sheetBody").innerHTML = sorted.length
    ? sorted
        .map(
          (e) => `
        <tr>
          <td>${e.date}</td>
          <td>${e.type === "income" ? "収入" : "支出"}</td>
          <td>${escapeHtml(e.category)}</td>
          <td>${escapeHtml(e.memo || "-")}</td>
          <td class="num">${fmtYen(e.amount)}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="5" style="text-align:center;color:#64748b;">データがありません</td></tr>`;

  $("sheetIncome").textContent = fmtYen(income);
  $("sheetExpense").textContent = fmtYen(expense);
  $("sheetBalance").textContent = fmtYen(balance);

  // コピー用テキスト（裏で保持）
  window._latestReportText = [
    `${state.meta.fiscalYear} ${state.meta.orgName} 収支報告書`,
    `収入合計\t${income}`,
    `支出合計\t${expense}`,
    `差引残高\t${balance}`,
    "",
    "日付\t区分\t費目\t内容\t金額",
    ...sorted.map((e) => `${e.date}\t${e.type === "income" ? "収入" : "支出"}\t${e.category}\t${e.memo || ""}\t${e.amount}`),
  ].join("\n");
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// イベント登録
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("is-active", p.id === `tab-${tab}`));
  });
});

$("openIncomeBtn").addEventListener("click", () => openForm("income"));
$("openExpenseBtn").addEventListener("click", () => openForm("expense"));
$("closeFormBtn").addEventListener("click", () => $("entryForm").classList.add("hidden"));

$("entryForm").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const amount = Number($("entryAmount").value);
  if (!Number.isFinite(amount) || amount <= 0) return;

  state.entries.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    type: $("entryType").value,
    date: $("entryDate").value,
    amount: Math.round(amount),
    category: $("entryCategory").value,
    memo: $("entryMemo").value.trim(),
  });
  saveState();
  renderAll();
  $("entryForm").classList.add("hidden");
  showToast("記録を保存しました");
});

$("recentList").addEventListener("click", (ev) => {
  const id = ev.target.dataset.del;
  if (!id) return;
  state.entries = state.entries.filter((e) => e.id !== id);
  saveState();
  renderAll();
  showToast("削除しました");
});

$("saveMetaBtn").addEventListener("click", () => {
  state.meta.orgName = $("orgNameInput").value.trim() || "町内会";
  state.meta.fiscalYear = $("fiscalYearInput").value.trim() || "2027年度";
  saveState();
  renderAll();
  showToast("設定を保存しました");
});

$("copyPromptBtn").addEventListener("click", async () => {
  await navigator.clipboard?.writeText($("aiPromptText").value);
  showToast("プロンプトをコピーしました");
});

$("copyReportBtn").addEventListener("click", async () => {
  await navigator.clipboard?.writeText(window._latestReportText || "");
  showToast("Excel貼り付け用テキストをコピーしました");
});

$("printReportBtn").addEventListener("click", () => {
  window.print();
});

$("downloadCsvBtn").addEventListener("click", () => {
  const rows = [["日付", "区分", "費目", "金額", "内容"]];
  state.entries.forEach((e) => rows.push([e.date, e.type === "income" ? "収入" : "支出", e.category, e.amount, e.memo]));
  const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  downloadFile("town_accounting.csv", csv, "text/csv;charset=utf-8");
  showToast("CSVをダウンロードしました");
});

$("exportJsonBtn").addEventListener("click", () => {
  downloadFile("town_accounting_backup.json", JSON.stringify(state, null, 2), "application/json");
  showToast("JSONを保存しました");
});

$("importJsonInput").addEventListener("change", async (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.entries)) throw new Error();
    state = {
      meta: { ...DEFAULT_STATE.meta, ...(data.meta || {}) },
      entries: data.entries,
    };
let currentReceiptUrl = "";

$("clearSampleBtn").addEventListener("click", () => {
  const sampleIds = new Set(
    (typeof SAMPLE_ENTRIES !== "undefined" ? SAMPLE_ENTRIES : [])
      .map((e) => e.id)
      .filter(Boolean)
  );
  const sampleSignatures = new Set(
    (typeof SAMPLE_ENTRIES !== "undefined" ? SAMPLE_ENTRIES : []).map(
      (e) => `${e.date}|${e.type}|${e.category}|${Number(e.amount)}|${(e.memo || "").trim()}`
    )
  );

  const beforeCount = state.entries.length;
  state.entries = state.entries.filter((e) => {
    const byId = e.id && sampleIds.has(e.id);
    const sig = `${e.date}|${e.type}|${e.category}|${Number(e.amount)}|${(e.memo || "").trim()}`;
    return !(byId || sampleSignatures.has(sig));
  });

  saveState();
  renderAll();
  const removed = beforeCount - state.entries.length;
  showToast(removed > 0 ? `サンプルを${removed}件消去しました` : "消去対象のサンプルがありません");
});

$("receiptCameraInput").addEventListener("change", (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  if (currentReceiptUrl) URL.revokeObjectURL(currentReceiptUrl);
  currentReceiptUrl = URL.createObjectURL(file);
  const img = $("receiptPreview");
  img.src = currentReceiptUrl;
  img.classList.remove("hidden");
  showToast("レシート写真を読み込みました");
});

$("clearReceiptBtn").addEventListener("click", () => {
  if (currentReceiptUrl) {
    URL.revokeObjectURL(currentReceiptUrl);
    currentReceiptUrl = "";
  }
  $("receiptCameraInput").value = "";
  const img = $("receiptPreview");
  img.removeAttribute("src");
  img.classList.add("hidden");
  showToast("写真を消しました");
});

$("copyPromptWithPhotoBtn").addEventListener("click", async () => {
  await navigator.clipboard?.writeText($("aiPromptText").value);
  showToast("AIチャットに画像を貼って使ってください");
});    saveState();
    renderAll();
    showToast("復元しました");
  } catch {
    showToast("JSONの読み込みに失敗しました");
  }
  ev.target.value = "";
});

$("seedBtn").addEventListener("click", () => {
  state.entries = structuredClone(SAMPLE_ENTRIES);
  saveState();
  renderAll();
  showToast("サンプルデータを読み込みました");
});

$("resetAllBtn").addEventListener("click", () => {
  if (!confirm("記録をすべて削除しますか？")) return;
  state = structuredClone(DEFAULT_STATE);
  saveState();
  renderAll();
  showToast("リセットしました");
});

renderAll();
