const STORAGE_KEY = "town_accounting_v2";

const CATEGORIES = {
  income: ["会費収入", "補助金・助成金", "繰越金", "その他収入"],
  expense: ["消耗品費", "集会・行事費", "光熱費", "通信・印刷費", "修繕費", "その他支出"],
};

const DEFAULT_STATE = {
  entries: [],
};

const $ = (id) => document.getElementById(id);
const fmtYen = (n) => "¥" + Number(n || 0).toLocaleString("ja-JP");

let state = loadState();
let currentReceiptUrl = "";
let toastTimer = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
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
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2200);
}

function setCategoryOptions(type) {
  const select = $("entryCategory");
  select.innerHTML = CATEGORIES[type]
    .map((c) => `<option value="${c}">${c}</option>`)
    .join("");
}

function openForm(type) {
  $("entryType").value = type;
  $("formTitle").textContent = type === "income" ? "収入を記録" : "支出を記録";
  setCategoryOptions(type);
  if (!$("entryDate").value) {
    $("entryDate").value = new Date().toISOString().slice(0, 10);
  }
  $("entryForm").classList.remove("hidden");
  $("entryAmount").focus();
}

function renderAll() {
  let income = 0;
  let expense = 0;
  const byCategory = {};

  for (const e of state.entries) {
    const amt = Number(e.amount) || 0;
    if (e.type === "income") income += amt;
    else expense += amt;
    const key = `${e.type === "income" ? "収入" : "支出"} / ${e.category}`;
    byCategory[key] = (byCategory[key] || 0) + amt;
  }

  $("balanceAmount").textContent = fmtYen(income - expense);
  $("totalIncome").textContent = fmtYen(income);
  $("totalExpense").textContent = fmtYen(expense);

  // 直近の記録
  const listEl = $("recentList");
  const sorted = [...state.entries].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  if (sorted.length === 0) {
    listEl.innerHTML = `<p class="empty-msg">まだ記録がありません。「+ 収入を記録」または「− 支出を記録」から追加してください。</p>`;
  } else {
    listEl.innerHTML = sorted
      .map(
        (e) => `
        <div class="entry-row">
          <div class="entry-main">
            <p class="entry-title">${escapeHtml(e.memo || e.category)}</p>
            <p class="entry-meta">${escapeHtml(e.date)} ・ ${escapeHtml(e.category)}</p>
          </div>
          <div class="entry-right">
            <span class="entry-amount ${e.type}">${e.type === "income" ? "+" : "-"}${fmtYen(e.amount)}</span>
            <button class="ghost-btn small" type="button" data-delete-id="${escapeHtml(e.id)}">削除</button>
          </div>
        </div>`
      )
      .join("");
  }

  // まとめ
  const sumEl = $("summaryList");
  const keys = Object.keys(byCategory);
  if (keys.length === 0) {
    sumEl.innerHTML = `<p class="empty-msg">データがありません。</p>`;
  } else {
    sumEl.innerHTML = keys
      .map(
        (k) => `
        <div class="summary-row">
          <span>${escapeHtml(k)}</span>
          <strong>${fmtYen(byCategory[k])}</strong>
        </div>`
      )
      .join("");
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// タブ切り替え
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.add("active");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});

// 収入・支出フォーム
$("openIncomeBtn").addEventListener("click", () => openForm("income"));
$("openExpenseBtn").addEventListener("click", () => openForm("expense"));
$("cancelFormBtn").addEventListener("click", () => $("entryForm").classList.add("hidden"));

$("entryForm").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const entry = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    type: $("entryType").value,
    date: $("entryDate").value,
    category: $("entryCategory").value,
    amount: Number($("entryAmount").value),
    memo: $("entryMemo").value.trim(),
  };
  state.entries.push(entry);
  saveState();
  renderAll();
  $("entryAmount").value = "";
  $("entryMemo").value = "";
  $("entryForm").classList.add("hidden");
  showToast("記録を保存しました");
});

// 1件ずつ削除
$("recentList").addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-delete-id]");
  if (!btn) return;
  const id = btn.dataset.deleteId;
  state.entries = state.entries.filter((e) => e.id !== id);
  saveState();
  renderAll();
  showToast("1件削除しました");
});

// レシート撮影＆プレビュー
$("receiptCameraInput").addEventListener("change", (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  if (currentReceiptUrl) URL.revokeObjectURL(currentReceiptUrl);
  currentReceiptUrl = URL.createObjectURL(file);
  $("receiptPreview").src = currentReceiptUrl;
  $("receiptPreviewWrap").classList.remove("hidden");
  showToast("レシート写真を読み込みました");
});

$("clearReceiptBtn").addEventListener("click", () => {
  if (currentReceiptUrl) {
    URL.revokeObjectURL(currentReceiptUrl);
    currentReceiptUrl = "";
  }
  $("receiptCameraInput").value = "";
  $("receiptPreview").removeAttribute("src");
  $("receiptPreviewWrap").classList.add("hidden");
  showToast("写真を消しました");
});

$("copyPromptWithPhotoBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("aiPromptText").value);
    showToast("プロンプトをコピーしました");
  } catch {
    showToast("コピーに失敗しました");
  }
});

// ツールタブ
$("printBtn").addEventListener("click", () => window.print());

$("exportJsonBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "town-accounting-backup.json";
  a.click();
  URL.revokeObjectURL(url);
});

$("importJsonInput").addEventListener("change", async (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.entries)) throw new Error();
    state = { entries: data.entries };
    saveState();
    renderAll();
    showToast("バックアップを復元しました");
  } catch {
    showToast("JSONの読み込みに失敗しました");
  }
  ev.target.value = "";
});

$("resetAllBtn").addEventListener("click", () => {
  if (!confirm("すべての記録を消去しますか？")) return;
  state = structuredClone(DEFAULT_STATE);
  saveState();
  renderAll();
  showToast("全データを消去しました");
});

// 初期描画
renderAll();
