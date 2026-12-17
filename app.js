// 1. الثوابت والبيانات الأساسية (State)
const MONTHS = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
];

const STORAGE_KEY = "masroufi_expenses_v1";
const THEME_KEY = "masroufi_theme";

let expenses = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];

const today = new Date();
let selectedYear = today.getFullYear();
let selectedMonth = today.getMonth();

// متغيرات جديدة لإدارة التعديل والتراجع
let editingId = null;
let lastDeleted = null; // يحفظ { item, index }
let undoTimer = null;

// 2. ربط عناصر الـ HTML
const currentYearEl = document.getElementById("currentYear");
const prevYearBtn = document.getElementById("prevYearBtn");
const nextYearBtn = document.getElementById("nextYearBtn");
const monthsBar = document.getElementById("monthsBar");
const selectedMonthNameEl = document.getElementById("selectedMonthName");
const totalAmountEl = document.getElementById("totalAmount");
const itemsCountEl = document.getElementById("itemsCount");
const expensesListEl = document.getElementById("expensesList");
const expenseForm = document.getElementById("expenseForm");
const titleInput = document.getElementById("titleInput");
const amountInput = document.getElementById("amountInput");
const submitBtn = document.getElementById("submitBtn");
const themeToggle = document.getElementById("themeToggle");

// عناصر التراجع والنسخ الاحتياطي
const undoToast = document.getElementById("undoToast");
const undoBtn = document.getElementById("undoBtn");
const exportBtn = document.getElementById("exportBtn");
const importBtn = document.getElementById("importBtn");
const importFile = document.getElementById("importFile");

// 3. دوال مساعدة
function getMonthKey(year, monthIndex) {
  const monthNumber = String(monthIndex + 1).padStart(2, "0");
  return `${year}-${monthNumber}`;
}

function saveExpenses() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// إلغاء وضع التعديل وإرجاع شريط الإضافة لوضعه الطبيعي
function cancelEditMode() {
  editingId = null;
  submitBtn.textContent = "+";
  submitBtn.style.background = "";
  titleInput.value = "";
  amountInput.value = "";
}

// 4. دوال العرض والتحديث
function renderMonths() {
  monthsBar.innerHTML = "";
  MONTHS.forEach((name, index) => {
    const btn = document.createElement("button");
    btn.className = `month-btn ${index === selectedMonth ? "active" : ""}`;
    btn.textContent = name;
    btn.addEventListener("click", () => {
      selectedMonth = index;
      cancelEditMode();
      renderApp();
    });
    monthsBar.appendChild(btn);
  });

  const activeBtn = monthsBar.querySelector(".month-btn.active");
  if (activeBtn) {
    activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }
}

function renderExpenses() {
  const currentKey = getMonthKey(selectedYear, selectedMonth);
  const filtered = expenses.filter(item => item.monthKey === currentKey);
  const total = filtered.reduce((sum, item) => sum + item.amount, 0);

  currentYearEl.textContent = selectedYear;
  selectedMonthNameEl.textContent = MONTHS[selectedMonth];
  totalAmountEl.textContent = `${total.toFixed(2)} ₪`;
  itemsCountEl.textContent = filtered.length;

  if (filtered.length === 0) {
    expensesListEl.innerHTML = `
      <div class="empty-state">
        لا توجد مصاريف مسجلة في ${MONTHS[selectedMonth]} ${selectedYear}.<br>
        ابدأ بإضافة أول بند من الأسفل 👇
      </div>
    `;
    return;
  }

  expensesListEl.innerHTML = "";
  filtered.slice().reverse().forEach(item => {
    const card = document.createElement("div");
    card.className = "expense-card";
    card.innerHTML = `
      <div class="expense-info" data-id="${item.id}">
        <div class="expense-title">${escapeHtml(item.title)}</div>
        <div class="expense-date">${item.date}</div>
      </div>
      <div class="expense-actions">
        <span class="expense-amount">${item.amount.toFixed(2)} ₪</span>
        <button class="delete-btn" data-id="${item.id}" aria-label="حذف">🗑️</button>
      </div>
    `;
    expensesListEl.appendChild(card);
  });
}

function renderApp() {
  renderMonths();
  renderExpenses();
}

// 5. الإضافة والتعديل
expenseForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const title = titleInput.value.trim();
  const amount = parseFloat(amountInput.value);
  if (!title || isNaN(amount) || amount <= 0) return;

  if (editingId !== null) {
    // وضع التعديل: نبحث عن البوكس ونحدّث بياناته فقط مع بقاء تاريخه ومكانه
    const target = expenses.find(item => item.id === editingId);
    if (target) {
      target.title = title;
      target.amount = amount;
    }
    cancelEditMode();
  } else {
    // وضع الإضافة العادي
    const now = new Date();
    const dateLabel = `${now.getDate()} ${MONTHS[now.getMonth()]}`;
    expenses.push({
      id: Date.now(),
      title: title,
      amount: amount,
      monthKey: getMonthKey(selectedYear, selectedMonth),
      date: dateLabel
    });
    titleInput.value = "";
    amountInput.value = "";
  }

  saveExpenses();
  renderExpenses();
  titleInput.focus();
});

// 6. الضغط على البوكس (للتعديل) أو على سلة المهملات (للحذف مع تراجع)
expensesListEl.addEventListener("click", (e) => {
  // أولاً: فحص زر الحذف
  const deleteBtn = e.target.closest(".delete-btn");
  if (deleteBtn) {
    const id = Number(deleteBtn.dataset.id);
    const index = expenses.findIndex(item => item.id === id);
    if (index === -1) return;

    // إذا كان البوكس المحذوف مفتوحاً للتعديل حالياً، نلغي وضع التعديل
    if (editingId === id) cancelEditMode();

    // نحفظ النسخة المحذوفة ومكانها مؤقتاً للتراجع
    const [removedItem] = expenses.splice(index, 1);
    lastDeleted = { item: removedItem, index };

    saveExpenses();
    renderExpenses();
    showUndoToast();
    return;
  }

  // ثانياً: فحص الضغط على البوكس نفسه للتعديل
  const infoBox = e.target.closest(".expense-info");
  if (infoBox) {
    const id = Number(infoBox.dataset.id);
    const target = expenses.find(item => item.id === id);
    if (!target) return;

    editingId = id;
    titleInput.value = target.title;
    amountInput.value = target.amount;
    submitBtn.textContent = "✓";
    submitBtn.style.background = "#d97706"; // لون برتقالي هادئ لتمييز وضع التعديل
    titleInput.focus();
  }
});

// إظهار شريط التراجع لمدة 4 ثوانٍ
function showUndoToast() {
  clearTimeout(undoTimer);
  undoToast.classList.remove("hidden");

  undoTimer = setTimeout(() => {
    undoToast.classList.add("hidden");
    lastDeleted = null;
  }, 4000);
}

// تنفيذ التراجع عند الضغط على الزر
undoBtn.addEventListener("click", () => {
  if (!lastDeleted) return;

  // نرجع العنصر إلى نفس مكانه الأصلي بالضبط باستخدام splice
  expenses.splice(lastDeleted.index, 0, lastDeleted.item);
  lastDeleted = null;
  clearTimeout(undoTimer);
  undoToast.classList.add("hidden");

  saveExpenses();
  renderExpenses();
});

// 7. النسخ الاحتياطي والاستعادة (Export & Import JSON)
exportBtn.addEventListener("click", () => {
  if (expenses.length === 0) {
    alert("لا توجد بيانات لتصديرها حالياً.");
    return;
  }

  const dataStr = JSON.stringify(expenses, null, 2);
  const blob = new Blob([dataStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  const dateTag = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `masroufi-backup-${dateTag}.json`;
  a.click();

  URL.revokeObjectURL(url);
});

importBtn.addEventListener("click", () => {
  importFile.click(); // نضغط على حقل الملفات المخفي برمجياً
});

importFile.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const imported = JSON.parse(event.target.result);

      // فحص أمان للتأكد أن الملف فعلاً مصفوفة مصاريف صالحة
      const isValid = Array.isArray(imported) && imported.every(
        item => item.id && item.title && typeof item.amount === "number" && item.monthKey
      );

      if (!isValid) {
        alert("الملف غير صالح أو تالف.");
        return;
      }

      if (confirm(`تم العثور على ${imported.length} بند. هل تريد استبدال البيانات الحالية بهذه النسخة؟`)) {
        expenses = imported;
        saveExpenses();
        cancelEditMode();
        renderApp();
        alert("تمت استعادة النسخة الاحتياطية بنجاح!");
      }
    } catch {
      alert("تعذّر قراءة الملف. تأكد أنه ملف نسخة احتياطية بصيغة JSON.");
    } finally {
      importFile.value = ""; // تصفير الحقل للسماح باختيار نفس الملف مجدداً لاحقاً
    }
  };
  reader.readAsText(file);
});

// 8. التنقل بين السنوات والوضع الليلي
prevYearBtn.addEventListener("click", () => {
  selectedYear--;
  cancelEditMode();
  renderApp();
});

nextYearBtn.addEventListener("click", () => {
  selectedYear++;
  cancelEditMode();
  renderApp();
});

function initTheme() {
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    themeToggle.textContent = "☀️";
  }
}

themeToggle.addEventListener("click", () => {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  if (isDark) {
    document.documentElement.removeAttribute("data-theme");
    localStorage.setItem(THEME_KEY, "light");
    themeToggle.textContent = "🌙";
  } else {
    document.documentElement.setAttribute("data-theme", "dark");
    localStorage.setItem(THEME_KEY, "dark");
    themeToggle.textContent = "☀️";
  }
});

// 9. تشغيل التطبيق
initTheme();
renderApp();

// تسجيل Service Worker للعمل بدون إنترنت
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}