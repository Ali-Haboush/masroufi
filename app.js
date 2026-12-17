// 1. الثوابت والبيانات الأساسية
const MONTHS = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
];

const DEFAULT_CATEGORY = "عام";
const STORAGE_KEY = "masroufi_expenses_v1";
const CATEGORIES_KEY = "masroufi_categories_v1";
const THEME_KEY = "masroufi_theme";

let expenses = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];

// تهيئة ذكية للتصنيفات: فاضية للمستخدم الجديد، ومحفوظة للمستخدم القديم (مثل كريم)
function loadCategories() {
  const saved = localStorage.getItem(CATEGORIES_KEY);
  if (saved !== null) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }

  // إذا كان لدى المستخدم مصاريف قديمة قبل هذا التحديث، نستخرج تصنيفاتها تلقائياً
  if (expenses.length > 0) {
    const recovered = [];
    expenses.forEach(item => {
      const cat = item.category && item.category.trim();
      if (cat && cat !== "الكل" && cat !== DEFAULT_CATEGORY && !recovered.includes(cat)) {
        recovered.push(cat);
      }
    });
    if (recovered.length > 0) {
      localStorage.setItem(CATEGORIES_KEY, JSON.stringify(recovered));
      return recovered;
    }
  }

  return []; // مستخدم جديد: يبدأ بدون تصنيفات
}

let categories = loadCategories();

const today = new Date();
let selectedYear = today.getFullYear();
let selectedMonth = today.getMonth();

let selectedCategory = categories.length > 0 ? categories[0] : DEFAULT_CATEGORY;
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
  return item.category && item.category.trim() ? item.category : DEFAULT_CATEGORY;
}

function getCatClass(cat) {
  if (cat === DEFAULT_CATEGORY) return "cat-general";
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
  selectedCategory = categories.length > 0 ? categories[0] : DEFAULT_CATEGORY;
  setPickerCategory(selectedCategory);
}

// إضافة تصنيف جديد
function addNewCategory() {
  const input = prompt("اكتب اسم التصنيف الجديد (مثلاً: البيت، مواصلات، شخصي):");
  if (!input) return;

  const cleanName = input.trim();
  if (!cleanName || cleanName === "الكل" || cleanName === DEFAULT_CATEGORY) return;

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

// حذف أي تصنيف مع نقل مصاريفه تلقائياً إلى "عام"
function deleteCategory(cat) {
  const count = expenses.filter(item => item.category === cat).length;
  const msg = count > 0
    ? `هل تريد حذف تصنيف "${cat}"؟\nسيتم نقل الـ ${count} بنود المسجلة تحته إلى "${DEFAULT_CATEGORY}" تلقائياً حتى لا تضيع بياناتك.`
    : `هل تريد حذف تصنيف "${cat}"؟`;

  if (!confirm(msg)) return;

  if (count > 0) {
    expenses.forEach(item => {
      if (item.category === cat) item.category = DEFAULT_CATEGORY;
    });
    saveExpenses();
  }

  categories = categories.filter(c => c !== cat);
  saveCategories();

  if (selectedCategory === cat) {
    selectedCategory = categories.length > 0 ? categories[0] : DEFAULT_CATEGORY;
  }
  if (activeFilter === cat) {
    activeFilter = "الكل";
  }

  renderApp();
}

// 4. دوال العرض والتحديث
function renderCategoryPicker() {
  categoryPicker.innerHTML = "";

  // إذا لم يضف المستخدم أي تصنيف بعد: نعرض الزر العريض الواضح
  if (categories.length === 0) {
    const wideAddBtn = document.createElement("button");
    wideAddBtn.type = "button";
    wideAddBtn.className = "add-cat-btn wide";
    wideAddBtn.textContent = "+ إضافة تصنيف جديد (اختياري)";
    wideAddBtn.addEventListener("click", addNewCategory);
    categoryPicker.appendChild(wideAddBtn);
    return;
  }

  // إذا وجدت تصنيفات: نعرضها كلها مع إمكانية حذف أي واحد منها + زر الإضافة
  categories.forEach(cat => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `cat-pill ${selectedCategory === cat ? "active" : ""}`;
    btn.dataset.cat = cat;

    const label = document.createElement("span");
    label.textContent = `🏷️ ${cat}`;
    btn.appendChild(label);

    const delSpan = document.createElement("span");
    delSpan.className = "cat-del-btn";
    delSpan.dataset.delCat = cat;
    delSpan.title = "حذف التصنيف";
    delSpan.textContent = "×";
    btn.appendChild(delSpan);

    categoryPicker.appendChild(btn);
  });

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
  let generalTotal = 0;
  let monthTotal = 0;

  monthItems.forEach(item => {
    const cat = getCategory(item);
    if (cat === DEFAULT_CATEGORY) {
      generalTotal += item.amount;
    } else {
      if (catTotals[cat] === undefined) catTotals[cat] = 0;
      catTotals[cat] += item.amount;
    }
    monthTotal += item.amount;
  });

  // نعرض شريط مجاميع التصنيفات فقط إذا كان هناك تصنيفات مضافة
  categoryTotalsEl.innerHTML = "";
  if (categories.length > 0) {
    const filterTabs = [
      { name: "الكل", total: monthTotal },
      ...categories.map(cat => ({ name: cat, total: catTotals[cat] || 0 }))
    ];

    // نعرض خانة "عام" فقط إذا كان هناك مصاريف محفوظة تحتها
    if (generalTotal > 0) {
      filterTabs.push({ name: DEFAULT_CATEGORY, total: generalTotal });
    }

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
        if (tab.name !== "الكل" && tab.name !== DEFAULT_CATEGORY && editingId === null) {
          setPickerCategory(tab.name);
        }
        renderExpenses();
      });
      categoryTotalsEl.appendChild(box);
    });
  }

  const displayed = activeFilter === "الكل"
    ? monthItems
    : monthItems.filter(item => getCategory(item) === activeFilter);

  const displayedTotal = displayed.reduce((sum, item) => sum + item.amount, 0);

  currentYearEl.textContent = selectedYear;
  selectedMonthNameEl.textContent = MONTHS[selectedMonth];
  filterTagEl.textContent = categories.length > 0 ? `(${activeFilter})` : "";
  totalAmountEl.textContent = `${displayedTotal.toFixed(2)} ₪`;
  itemsCountEl.textContent = displayed.length;

  // رسالة الترحيب للمستخدم الجديد (لا توجد مصاريف ولا تصنيفات بعد)
  if (expenses.length === 0 && categories.length === 0) {
    expensesListEl.innerHTML = `
      <div class="welcome-card">
        <h3>أهلاً بك في "مصاريفي" 👋</h3>
        <p>رتّب مصاريفك بسهولة وبدون إنترنت:</p>
        <ul>
          <li>• <strong>تنظيم بالتصنيفات (اختياري):</strong> اضغط على زر <strong>"+ إضافة تصنيف جديد"</strong> بالأسفل لإضافة تصنيفاتك الخاصة (مثل: البيت، مواصلات، شخصي، أو أسماء).</li>
          <li>• <strong>إضافة سريعة:</strong> يمكنك البدء فوراً بكتابة المصروف والمبلغ من الأسفل، وسيُحفظ تلقائياً تحت تصنيف <strong>"عام"</strong>.</li>
        </ul>
      </div>
    `;
    return;
  }

  if (displayed.length === 0) {
    const label = activeFilter === "الكل"
      ? `لا توجد مصاريف مسجلة في ${MONTHS[selectedMonth]} ${selectedYear}.`
      : `لا توجد مصاريف لتصنيف "${escapeHtml(activeFilter)}" في ${MONTHS[selectedMonth]}.`;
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

// 5. اختيار التصنيف أو حذفه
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

  const activeCat = categories.includes(selectedCategory) ? selectedCategory : DEFAULT_CATEGORY;

  if (editingId !== null) {
    const target = expenses.find(item => item.id === editingId);
    if (target) {
      target.title = title;
      target.amount = amount;
      target.category = activeCat;
    }
    cancelEditMode();
  } else {
    const now = new Date();
    const dateLabel = `${now.getDate()} ${MONTHS[now.getMonth()]}`;
    expenses.push({
      id: Date.now(),
      title: title,
      amount: amount,
      category: activeCat,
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

  const headers = ["التاريخ", "الشهر", "التصنيف", "الوصف", "المبلغ"];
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

// استعادة نسخة احتياطية مع اكتشاف التصنيفات تلقائياً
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
            category: cols[2] || DEFAULT_CATEGORY,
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
          if (cat && cat !== "الكل" && cat !== DEFAULT_CATEGORY && !categories.includes(cat)) {
            categories.push(cat);
          }
        });
        saveCategories();

        expenses = imported;
        saveExpenses();
        selectedCategory = categories.length > 0 ? categories[0] : DEFAULT_CATEGORY;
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