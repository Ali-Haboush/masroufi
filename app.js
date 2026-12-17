// 1. الثوابت والبيانات الأساسية
const MONTHS = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
];

const DEFAULT_CATEGORIES = ["البيت", "كريم", "طارق"];
const STORAGE_KEY = "masroufi_expenses_v1";
const CATEGORIES_KEY = "masroufi_categories_v1";
const THEME_KEY = "masroufi_theme";

let expenses = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
let categories = JSON.parse(localStorage.getItem(CATEGORIES_KEY)) || [...DEFAULT_CATEGORIES];
if (!Array.isArray(categories) || categories.length === 0) {
  categories = [...DEFAULT_CATEGORIES];
}

const today = new Date();
let selectedYear = today.getFullYear();
let selectedMonth = today.getMonth();

let selectedCategory = categories[0];
let activeFilter = "الكل";
let editingId = null;
let lastDeleted = null;
let undoTimer = null;

// 2. ربط عناصر الـ HTML
const currentYearEl = document.getElementById("currentYear");
const prevYearBtn = document.getElementById("prevYearBtn");
const nextYearBtn = document.getElementById("nextYearBtn");
const monthsBar = document.getElementById("monthsBar");
const selectedMonthNameEl = document.getElementById("selectedMonthName");
const filterTagEl = document.getElementById("filterTag");
const totalAmountEl = document.getElementById("totalAmount");
const itemsCountEl = document.getElementById("itemsCount");
const categoryTotalsEl = document.getElementById("categoryTotals");
const expensesListEl = document.getElementById("expensesList");
const expenseForm = document.getElementById("expenseForm");
const categoryPicker = document.getElementById("categoryPicker");
const titleInput = document.getElementById("titleInput");
const amountInput = document.getElementById("amountInput");
const submitBtn = document.getElementById("submitBtn");
const themeToggle = document.getElementById("themeToggle");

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

function saveCategories() {
  localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function getCategory(item) {
  return item.category && item.category.trim() ? item.category : categories[0];
}

function getCatClass(cat) {
  const idx = categories.indexOf(cat);
  const colorIndex = idx >= 0 ? idx % 6 : 0;
  return `cat-c${colorIndex}`;
}

function formatShort(num) {
  return Number.isInteger(num) ? num : num.toFixed(2);
}

function setPickerCategory(cat) {
  selectedCategory = cat;
  categoryPicker.querySelectorAll(".cat-pill").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.cat === cat);
  });
}

function cancelEditMode() {
  editingId = null;
  submitBtn.textContent = "+";
  submitBtn.style.background = "";
  titleInput.value = "";
  amountInput.value = "";
}

// إضافة تصنيف جديد
function addNewCategory() {
  const input = prompt("اكتب اسم التصنيف أو الشخص الجديد:");
  if (!input) return;

  const cleanName = input.trim();
  if (!cleanName || cleanName === "الكل") return;

  if (!categories.includes(cleanName)) {
    categories.push(cleanName);
    saveCategories();
  }

  selectedCategory = cleanName;
  renderCategoryPicker();
  renderExpenses();

  const activePill = categoryPicker.querySelector(".cat-pill.active");
  if (activePill) {
    activePill.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }
}

// حذف تصنيف مضاف مع نقل مصاريفه تلقائياً إلى "البيت"
function deleteCategory(cat) {
  if (DEFAULT_CATEGORIES.includes(cat)) return;

  const count = expenses.filter(item => item.category === cat).length;
  const msg = count > 0
    ? `هل تريد حذف تصنيف "${cat}"؟\nسيتم نقل الـ ${count} بنود المسجلة تحته إلى تصنيف "البيت" تلقائياً حتى لا تضيع بياناتك.`
    : `هل تريد حذف تصنيف "${cat}"؟`;

  if (!confirm(msg)) return;

  if (count > 0) {
    expenses.forEach(item => {
      if (item.category === cat) item.category = DEFAULT_CATEGORIES[0];
    });
    saveExpenses();
  }

  categories = categories.filter(c => c !== cat);
  saveCategories();

  if (selectedCategory === cat) selectedCategory = categories[0];
  if (activeFilter === cat) activeFilter = "الكل";

  renderApp();
}

// 4. دوال العرض والتحديث
function renderCategoryPicker() {
  categoryPicker.innerHTML = "";

  categories.forEach(cat => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `cat-pill ${selectedCategory === cat ? "active" : ""}`;
    btn.dataset.cat = cat;

    const label = document.createElement("span");
    label.textContent = cat === "البيت" ? `🏠 ${cat}` : `👤 ${cat}`;
    btn.appendChild(label);

    // إضافة علامة × للتصنيفات المضافة فقط
    if (!DEFAULT_CATEGORIES.includes(cat)) {
      const delSpan = document.createElement("span");
      delSpan.className = "cat-del-btn";
      delSpan.dataset.delCat = cat;
      delSpan.title = "حذف التصنيف";
      delSpan.textContent = "×";
      btn.appendChild(delSpan);
    }

    categoryPicker.appendChild(btn);
  });

  // زر البلس لإضافة تصنيف جديد
  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "add-cat-btn";
  addBtn.title = "إضافة تصنيف جديد";
  addBtn.setAttribute("aria-label", "إضافة تصنيف جديد");
  addBtn.textContent = "+";
  addBtn.addEventListener("click", addNewCategory);
  categoryPicker.appendChild(addBtn);
}

function renderMonths() {
  monthsBar.innerHTML = "";
  MONTHS.forEach((name, index) => {
    const btn = document.createElement("button");
    btn.className = `month-btn ${index === selectedMonth ? "active" : ""}`;
    btn.textContent = name;
    btn.addEventListener("click", () => {
      selectedMonth = index;
      activeFilter = "الكل";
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
  const monthItems = expenses.filter(item => item.monthKey === currentKey);

  const catTotals = {};
  categories.forEach(cat => { catTotals[cat] = 0; });
  let monthTotal = 0;

  monthItems.forEach(item => {
    const cat = getCategory(item);
    if (catTotals[cat] === undefined) catTotals[cat] = 0;
    catTotals[cat] += item.amount;
    monthTotal += item.amount;
  });

  const filterTabs = [
    { name: "الكل", total: monthTotal },
    ...categories.map(cat => ({ name: cat, total: catTotals[cat] }))
  ];

  categoryTotalsEl.innerHTML = "";
  filterTabs.forEach(tab => {
    const box = document.createElement("button");
    box.type = "button";
    box.className = `cat-total-box ${activeFilter === tab.name ? "active" : ""}`;
    box.innerHTML = `
      <span class="cat-total-name">${escapeHtml(tab.name)}</span>
      <span class="cat-total-val">${formatShort(tab.total)} ₪</span>
    `;
    box.addEventListener("click", () => {
      activeFilter = tab.name;
      if (tab.name !== "الكل" && editingId === null) {
        setPickerCategory(tab.name);
      }
      renderExpenses();
    });
    categoryTotalsEl.appendChild(box);
  });

  const displayed = activeFilter === "الكل"
    ? monthItems
    : monthItems.filter(item => getCategory(item) === activeFilter);

  const displayedTotal = displayed.reduce((sum, item) => sum + item.amount, 0);

  currentYearEl.textContent = selectedYear;
  selectedMonthNameEl.textContent = MONTHS[selectedMonth];
  filterTagEl.textContent = `(${activeFilter})`;
  totalAmountEl.textContent = `${displayedTotal.toFixed(2)} ₪`;
  itemsCountEl.textContent = displayed.length;

  if (displayed.length === 0) {
    const label = activeFilter === "الكل"
      ? `لا توجد مصاريف مسجلة في ${MONTHS[selectedMonth]} ${selectedYear}.`
      : `لا توجد مصاريف لصنف "${escapeHtml(activeFilter)}" في ${MONTHS[selectedMonth]}.`;
    expensesListEl.innerHTML = `
      <div class="empty-state">
        ${label}<br>
        ابدأ بإضافة أول بند من الأسفل 👇
      </div>
    `;
    return;
  }

  expensesListEl.innerHTML = "";
  displayed.slice().reverse().forEach(item => {
    const cat = getCategory(item);
    const card = document.createElement("div");
    card.className = "expense-card";
    card.innerHTML = `
      <div class="expense-info" data-id="${item.id}">
        <div class="expense-title">${escapeHtml(item.title)}</div>
        <div class="expense-meta">
          <span class="cat-badge ${getCatClass(cat)}">${escapeHtml(cat)}</span>
          <span class="expense-date">${item.date}</span>
        </div>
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
  renderCategoryPicker();
  renderMonths();
  renderExpenses();
}

// 5. اختيار الصنف أو حذف تصنيف مضاف
categoryPicker.addEventListener("click", (e) => {
  const delBtn = e.target.closest(".cat-del-btn");
  if (delBtn) {
    e.stopPropagation();
    deleteCategory(delBtn.dataset.delCat);
    return;
  }

  const pill = e.target.closest(".cat-pill");
  if (!pill) return;
  setPickerCategory(pill.dataset.cat);
});

// 6. الإضافة والتعديل
expenseForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const title = titleInput.value.trim();
  const amount = parseFloat(amountInput.value);
  if (!title || isNaN(amount) || amount <= 0) return;

  if (editingId !== null) {
    const target = expenses.find(item => item.id === editingId);
    if (target) {
      target.title = title;
      target.amount = amount;
      target.category = selectedCategory;
    }
    cancelEditMode();
  } else {
    const now = new Date();
    const dateLabel = `${now.getDate()} ${MONTHS[now.getMonth()]}`;
    expenses.push({
      id: Date.now(),
      title: title,
      amount: amount,
      category: selectedCategory,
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

// 7. التعديل والحذف مع التراجع
expensesListEl.addEventListener("click", (e) => {
  const deleteBtn = e.target.closest(".delete-btn");
  if (deleteBtn) {
    const id = Number(deleteBtn.dataset.id);
    const index = expenses.findIndex(item => item.id === id);
    if (index === -1) return;

    if (editingId === id) cancelEditMode();

    const [removedItem] = expenses.splice(index, 1);
    lastDeleted = { item: removedItem, index };

    saveExpenses();
    renderExpenses();
    showUndoToast();
    return;
  }

  const infoBox = e.target.closest(".expense-info");
  if (infoBox) {
    const id = Number(infoBox.dataset.id);
    const target = expenses.find(item => item.id === id);
    if (!target) return;

    editingId = id;
    titleInput.value = target.title;
    amountInput.value = target.amount;
    setPickerCategory(getCategory(target));
    submitBtn.textContent = "✓";
    submitBtn.style.background = "#d97706";
    titleInput.focus();
  }
});

function showUndoToast() {
  clearTimeout(undoTimer);
  undoToast.classList.remove("hidden");

  undoTimer = setTimeout(() => {
    undoToast.classList.add("hidden");
    lastDeleted = null;
  }, 4000);
}

undoBtn.addEventListener("click", () => {
  if (!lastDeleted) return;
  expenses.splice(lastDeleted.index, 0, lastDeleted.item);
  lastDeleted = null;
  clearTimeout(undoTimer);
  undoToast.classList.add("hidden");

  saveExpenses();
  renderExpenses();
});

// 8. تصدير ملف إكسل (CSV)
function csvEscape(value) {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

exportBtn.addEventListener("click", () => {
  if (expenses.length === 0) {
    alert("لا توجد بيانات لتصديرها حالياً.");
    return;
  }

  const headers = ["التاريخ", "الشهر", "الصنف", "الوصف", "المبلغ"];
  const rows = expenses.map(item => [
    csvEscape(item.date),
    csvEscape(item.monthKey),
    csvEscape(getCategory(item)),
    csvEscape(item.title),
    item.amount
  ].join(","));

  const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  const dateTag = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `مصاريفي-${dateTag}.csv`;
  a.click();

  URL.revokeObjectURL(url);
});

// استعادة نسخة احتياطية مع اكتشاف الأصناف الجديدة تلقائياً
importBtn.addEventListener("click", () => {
  importFile.click();
});

function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      current += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

importFile.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const text = event.target.result.replace(/^\uFEFF/, "").trim();
      let imported = [];

      if (file.name.endsWith(".json") || text.startsWith("[")) {
        imported = JSON.parse(text);
      } else {
        const lines = text.split(/\r?\n/).filter(l => l.trim() !== "");
        for (let i = 1; i < lines.length; i++) {
          const cols = parseCsvLine(lines[i]);
          if (cols.length < 5) continue;
          const amount = parseFloat(cols[4]);
          if (isNaN(amount)) continue;
          imported.push({
            id: Date.now() + i,
            date: cols[0],
            monthKey: cols[1],
            category: cols[2] || categories[0],
            title: cols[3],
            amount: amount
          });
        }
      }

      if (!Array.isArray(imported) || imported.length === 0) {
        alert("الملف فارغ أو غير صالح.");
        return;
      }

      if (confirm(`تم العثور على ${imported.length} بند. هل تريد استبدال البيانات الحالية بهذه النسخة؟`)) {
        imported.forEach(item => {
          const cat = item.category && item.category.trim();
          if (cat && cat !== "الكل" && !categories.includes(cat)) {
            categories.push(cat);
          }
        });
        saveCategories();

        expenses = imported;
        saveExpenses();
        cancelEditMode();
        activeFilter = "الكل";
        renderApp();
        alert("تمت استعادة البيانات بنجاح!");
      }
    } catch {
      alert("تعذّر قراءة الملف. تأكد أنه ملف إكسل (CSV) مصدّر من التطبيق.");
    } finally {
      importFile.value = "";
    }
  };
  reader.readAsText(file, "UTF-8");
});

// 9. التنقل بين السنوات والوضع الليلي
prevYearBtn.addEventListener("click", () => {
  selectedYear--;
  activeFilter = "الكل";
  cancelEditMode();
  renderApp();
});

nextYearBtn.addEventListener("click", () => {
  selectedYear++;
  activeFilter = "الكل";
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

// 10. تشغيل التطبيق + محرك الأوفلاين
initTheme();
renderApp();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}