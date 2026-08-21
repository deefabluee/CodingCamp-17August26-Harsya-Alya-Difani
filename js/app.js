/**
 * app.js  -  Expense & Budget Visualizer
 * Features: Add/Delete transactions, LocalStorage, Pie chart,
 *           Sort, Spend-limit highlight, Monthly summary, Dark/Light mode
 */

/* ════════════════════════════════════════════════
   CONSTANTS
════════════════════════════════════════════════ */
const STORAGE_KEY       = 'ebv_transactions';
const STORAGE_LIMIT_KEY = 'ebv_spend_limit';
const STORAGE_THEME_KEY = 'ebv_theme';

const CATEGORY_COLORS = {
  Food:      '#f59e0b',   // amber  - matches badge
  Transport: '#818cf8',   // violet - matches primary gradient
  Fun:       '#ec4899',   // pink   - matches gradient mid
};

const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

/* ════════════════════════════════════════════════
   STATE
════════════════════════════════════════════════ */
let transactions = loadTransactions();
let spendLimit   = loadLimit();
let chart        = null;
let sortMode     = 'newest';

/* ════════════════════════════════════════════════
   DOM REFS
════════════════════════════════════════════════ */
const form            = document.getElementById('transactionForm');
const itemNameInput   = document.getElementById('itemName');
const amountInput     = document.getElementById('amount');
const categorySelect  = document.getElementById('category');
const nameError       = document.getElementById('nameError');
const amountError     = document.getElementById('amountError');
const categoryError   = document.getElementById('categoryError');
const totalBalanceEl  = document.getElementById('totalBalance');
const transactionList = document.getElementById('transactionList');
const emptyMsg        = document.getElementById('emptyMsg');
const chartEmptyMsg   = document.getElementById('chartEmpty');
const sortSelect      = document.getElementById('sortSelect');
const limitInput      = document.getElementById('limitInput');
const setLimitBtn     = document.getElementById('setLimitBtn');
const clearLimitBtn   = document.getElementById('clearLimitBtn');
const limitStatus     = document.getElementById('limitStatus');
const monthlySummary  = document.getElementById('monthlySummary');
const summaryEmpty    = document.getElementById('summaryEmpty');
const themeToggle     = document.getElementById('themeToggle');
const themeIcon       = document.getElementById('themeIcon');

/* ════════════════════════════════════════════════
   LOCAL STORAGE HELPERS
════════════════════════════════════════════════ */
function loadTransactions() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

function loadLimit() {
  const v = parseFloat(localStorage.getItem(STORAGE_LIMIT_KEY));
  return isNaN(v) ? null : v;
}

function saveLimit() {
  if (spendLimit === null) {
    localStorage.removeItem(STORAGE_LIMIT_KEY);
  } else {
    localStorage.setItem(STORAGE_LIMIT_KEY, String(spendLimit));
  }
}

/* ════════════════════════════════════════════════
   THEME
════════════════════════════════════════════════ */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(STORAGE_THEME_KEY, theme);

  // Update chart colours when theme switches
  if (chart) {
    chart.options.plugins.legend.labels.color =
      theme === 'dark' ? '#ede9fe' : '#1e1b4b';
    chart.update();
  }
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_THEME_KEY);
  const preferred = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  applyTheme(saved || preferred);
}

themeToggle.addEventListener('click', function () {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

/* ════════════════════════════════════════════════
   FORMATTING
════════════════════════════════════════════════ */
function formatRupiah(amount) {
  return 'Rp ' + Number(amount).toLocaleString('id-ID');
}

function monthKey(id) {
  const d = new Date(id);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function monthLabel(key) {
  const [y, m] = key.split('-');
  return MONTH_NAMES[parseInt(m, 10) - 1] + ' ' + y;
}

/* ════════════════════════════════════════════════
   VALIDATION
════════════════════════════════════════════════ */
function validate() {
  let valid = true;

  const name = itemNameInput.value.trim();
  if (!name) { showError(itemNameInput, nameError); valid = false; }
  else        { clearError(itemNameInput, nameError); }

  const amount = parseFloat(amountInput.value);
  if (!amountInput.value || isNaN(amount) || amount <= 0) {
    showError(amountInput, amountError); valid = false;
  } else { clearError(amountInput, amountError); }

  const category = categorySelect.value;
  if (!category) { showError(categorySelect, categoryError); valid = false; }
  else           { clearError(categorySelect, categoryError); }

  return valid;
}

function showError(input, errorEl) {
  input.classList.add('invalid');
  errorEl.classList.add('visible');
}

function clearError(input, errorEl) {
  input.classList.remove('invalid');
  errorEl.classList.remove('visible');
}

/* ════════════════════════════════════════════════
   ADD TRANSACTION
════════════════════════════════════════════════ */
form.addEventListener('submit', function (e) {
  e.preventDefault();
  if (!validate()) return;

  transactions.push({
    id:       Date.now(),
    name:     itemNameInput.value.trim(),
    amount:   parseFloat(amountInput.value),
    category: categorySelect.value,
  });

  saveTransactions();
  renderAll();
  resetForm();
});

function resetForm() {
  form.reset();
  [itemNameInput, amountInput, categorySelect].forEach(el => el.classList.remove('invalid'));
  [nameError, amountError, categoryError].forEach(el => el.classList.remove('visible'));
}

/* ════════════════════════════════════════════════
   DELETE TRANSACTION
════════════════════════════════════════════════ */
function deleteTransaction(id) {
  transactions = transactions.filter(t => t.id !== id);
  saveTransactions();
  renderAll();
}

transactionList.addEventListener('click', function (e) {
  const btn = e.target.closest('.btn-delete');
  if (!btn) return;
  deleteTransaction(parseInt(btn.dataset.id, 10));
});

/* ════════════════════════════════════════════════
   SPEND LIMIT
════════════════════════════════════════════════ */
// Pre-fill input if limit already saved
if (spendLimit !== null) limitInput.value = spendLimit;

setLimitBtn.addEventListener('click', function () {
  const v = parseFloat(limitInput.value);
  if (isNaN(v) || v <= 0) {
    limitInput.classList.add('invalid');
    return;
  }
  limitInput.classList.remove('invalid');
  spendLimit = v;
  saveLimit();
  renderAll();
});

clearLimitBtn.addEventListener('click', function () {
  spendLimit = null;
  saveLimit();
  limitInput.value = '';
  limitInput.classList.remove('invalid');
  renderAll();
});

function renderLimitStatus() {
  if (spendLimit === null) {
    limitStatus.style.display = 'none';
    totalBalanceEl.classList.remove('over-limit');
    return;
  }

  const total = transactions.reduce((s, t) => s + t.amount, 0);
  const pct   = (total / spendLimit) * 100;

  limitStatus.style.display = 'block';
  limitStatus.className = 'limit-status';

  if (pct >= 100) {
    limitStatus.classList.add('over');
    limitStatus.textContent =
      'Over limit! Spent ' + formatRupiah(total) + ' of ' + formatRupiah(spendLimit) +
      ' (' + pct.toFixed(0) + '%)';
    totalBalanceEl.classList.add('over-limit');
  } else if (pct >= 80) {
    limitStatus.classList.add('warning');
    limitStatus.textContent =
      'Approaching limit — ' + pct.toFixed(0) + '% used (' +
      formatRupiah(total) + ' / ' + formatRupiah(spendLimit) + ')';
    totalBalanceEl.classList.remove('over-limit');
  } else {
    limitStatus.classList.add('ok');
    limitStatus.textContent =
      'Within limit — ' + pct.toFixed(0) + '% used (' +
      formatRupiah(total) + ' / ' + formatRupiah(spendLimit) + ')';
    totalBalanceEl.classList.remove('over-limit');
  }
}

/* ════════════════════════════════════════════════
   SORT
════════════════════════════════════════════════ */
sortSelect.addEventListener('change', function () {
  sortMode = this.value;
  renderList();
});

function getSorted() {
  const arr = [...transactions];
  switch (sortMode) {
    case 'newest':      return arr.reverse();
    case 'oldest':      return arr;
    case 'amount-desc': return arr.sort((a, b) => b.amount - a.amount);
    case 'amount-asc':  return arr.sort((a, b) => a.amount - b.amount);
    case 'category':    return arr.sort((a, b) => a.category.localeCompare(b.category));
    default:            return arr.reverse();
  }
}

/* ════════════════════════════════════════════════
   RENDER: BALANCE
════════════════════════════════════════════════ */
function renderBalance() {
  const total = transactions.reduce((s, t) => s + t.amount, 0);
  totalBalanceEl.textContent = formatRupiah(total);
}

/* ════════════════════════════════════════════════
   RENDER: TRANSACTION LIST
════════════════════════════════════════════════ */
function renderList() {
  transactionList.querySelectorAll('.transaction-item').forEach(el => el.remove());

  if (transactions.length === 0) {
    emptyMsg.style.display = 'block';
    return;
  }
  emptyMsg.style.display = 'none';

  const total    = transactions.reduce((s, t) => s + t.amount, 0);
  const isOver   = spendLimit !== null && total > spendLimit;

  getSorted().forEach(t => {
    const item = document.createElement('div');
    item.className = 'transaction-item' + (isOver ? ' over-limit-item' : '');

    const flagHtml = isOver
      ? '<span class="limit-flag">Over limit</span>'
      : '';

    item.innerHTML =
      '<div class="txn-info">' +
        '<span class="txn-name">' + escapeHtml(t.name) + '</span>' +
        '<span class="txn-meta">' +
          '<span class="txn-badge badge-' + t.category + '">' + t.category + '</span>' +
          flagHtml +
        '</span>' +
      '</div>' +
      '<span class="txn-amount">-' + formatRupiah(t.amount) + '</span>' +
      '<button class="btn-delete" aria-label="Delete ' + escapeHtml(t.name) +
        '" data-id="' + t.id + '">&#x2715;</button>';

    transactionList.appendChild(item);
  });
}

/* ════════════════════════════════════════════════
   RENDER: PIE CHART
════════════════════════════════════════════════ */
function renderChart() {
  const totals = { Food: 0, Transport: 0, Fun: 0 };
  transactions.forEach(t => { if (totals[t.category] !== undefined) totals[t.category] += t.amount; });

  const labels = Object.keys(totals).filter(k => totals[k] > 0);
  const data   = labels.map(k => totals[k]);
  const colors = labels.map(k => CATEGORY_COLORS[k]);
  const canvas = document.getElementById('spendingChart');
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const legendColor = isDark ? '#ede9fe' : '#1e1b4b';

  if (labels.length === 0) {
    chartEmptyMsg.style.display = 'block';
    canvas.style.display = 'none';
    if (chart) { chart.destroy(); chart = null; }
    return;
  }

  chartEmptyMsg.style.display = 'none';
  canvas.style.display = 'block';

  if (chart) {
    chart.data.labels                      = labels;
    chart.data.datasets[0].data            = data;
    chart.data.datasets[0].backgroundColor = colors;
    chart.options.plugins.legend.labels.color = legendColor;
    chart.update();
    return;
  }

  chart = new Chart(canvas, {
    type: 'pie',
    data: {
      labels: labels,
      datasets: [{
        data:            data,
        backgroundColor: colors,
        borderWidth:     2,
        borderColor:     'transparent',
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            font:          { size: 13 },
            padding:       16,
            usePointStyle: true,
            color:         legendColor,
          },
        },
        tooltip: {
          callbacks: {
            label: function (ctx) {
              const val   = ctx.parsed;
              const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
              const pct   = total ? ((val / total) * 100).toFixed(1) : 0;
              return ' ' + formatRupiah(val) + '  (' + pct + '%)';
            },
          },
        },
      },
    },
  });
}

/* ════════════════════════════════════════════════
   RENDER: MONTHLY SUMMARY
════════════════════════════════════════════════ */
function renderMonthlySummary() {
  // Remove existing month blocks (keep summaryEmpty)
  monthlySummary.querySelectorAll('.month-block').forEach(el => el.remove());

  if (transactions.length === 0) {
    summaryEmpty.style.display = 'block';
    return;
  }
  summaryEmpty.style.display = 'none';

  // Group by year-month
  const groups = {};
  transactions.forEach(t => {
    const key = monthKey(t.id);
    if (!groups[key]) groups[key] = [];
    groups[key].push(t);
  });

  // Sort months newest first
  const sortedKeys = Object.keys(groups).sort((a, b) => b.localeCompare(a));

  // Find highest month total for the bar scale
  const maxTotal = Math.max(...sortedKeys.map(k =>
    groups[k].reduce((s, t) => s + t.amount, 0)
  ));

  sortedKeys.forEach(key => {
    const txns  = groups[key];
    const total = txns.reduce((s, t) => s + t.amount, 0);
    const count = txns.length;
    const avg   = total / count;
    const isOverMonth = spendLimit !== null && total > spendLimit;
    const barPct = maxTotal > 0 ? Math.min((total / maxTotal) * 100, 100) : 0;

    // Category breakdown for this month
    const cats = {};
    txns.forEach(t => { cats[t.category] = (cats[t.category] || 0) + t.amount; });
    const topCat = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];

    const block = document.createElement('div');
    block.className = 'month-block';
    block.innerHTML =
      '<p class="month-title">' + monthLabel(key) + '</p>' +
      '<div class="month-stats">' +
        '<div class="month-stat">' +
          '<p class="month-stat-label">Total</p>' +
          '<p class="month-stat-value' + (isOverMonth ? ' over' : '') + '">' +
            formatRupiah(total) +
          '</p>' +
        '</div>' +
        '<div class="month-stat">' +
          '<p class="month-stat-label">Transactions</p>' +
          '<p class="month-stat-value">' + count + '</p>' +
        '</div>' +
        '<div class="month-stat">' +
          '<p class="month-stat-label">Avg / txn</p>' +
          '<p class="month-stat-value">' + formatRupiah(Math.round(avg)) + '</p>' +
        '</div>' +
        '<div class="month-stat">' +
          '<p class="month-stat-label">Top category</p>' +
          '<p class="month-stat-value">' + (topCat ? topCat[0] : '-') + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="month-bar-wrap">' +
        '<div class="month-bar' + (isOverMonth ? ' over' : '') + '" style="width:' + barPct + '%"></div>' +
      '</div>';

    monthlySummary.appendChild(block);
  });
}

/* ════════════════════════════════════════════════
   MASTER RENDER
════════════════════════════════════════════════ */
function renderAll() {
  renderBalance();
  renderLimitStatus();
  renderList();
  renderChart();
  renderMonthlySummary();
}

/* ════════════════════════════════════════════════
   CLEAR VALIDATION ON INPUT
════════════════════════════════════════════════ */
itemNameInput.addEventListener('input',   () => clearError(itemNameInput,  nameError));
amountInput.addEventListener('input',     () => clearError(amountInput,    amountError));
categorySelect.addEventListener('change', () => clearError(categorySelect, categoryError));

/* ════════════════════════════════════════════════
   XSS HELPER
════════════════════════════════════════════════ */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#39;');
}

/* ════════════════════════════════════════════════
   INIT
════════════════════════════════════════════════ */
initTheme();
renderAll();

