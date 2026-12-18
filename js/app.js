import { supabase, KURI_CONFIG, isSupabaseConfigured } from './config.js';

// ============================================================================
// Application State
// ============================================================================
const state = {
  isAdminPage: false,
  isAuthenticatedAdmin: false,
  activeTab: 'members', // 'members' | 'payments'
  selectedMonthNo: null,
  members: [],
  months: [],
  payments: [],
  realtimeChannel: null,
  celebrationShown: false,
  deletingMemberId: null,
};

// ============================================================================
// Utility Helpers
// ============================================================================
function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return `${KURI_CONFIG.CURRENCY_SYMBOL}${num.toLocaleString('en-IN')}`;
}

function getCurrentYearMonth() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateDisplay(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return escapeHtml(dateStr);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getInitials(name) {
  if (!name) return 'K';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function renderAvatarHtml(memberOrName, photoUrl, size = 'sm') {
  const name = typeof memberOrName === 'string' ? memberOrName : memberOrName?.name || 'Member';
  const url = photoUrl ?? (typeof memberOrName === 'object' ? memberOrName?.photo_url : null);
  const initials = escapeHtml(getInitials(name));
  const imgClass = size === 'lg' ? 'member-avatar-lg' : 'member-avatar';
  const fallbackClass = size === 'lg' ? 'member-avatar-fallback-lg' : 'member-avatar-fallback';

  if (url) {
    return `
      <img
        src="${escapeHtml(url)}"
        alt="${escapeHtml(name)}"
        class="${imgClass}"
        onerror="this.style.display='none'; this.nextElementSibling.style.display='inline-flex';"
      />
      <span class="${fallbackClass}" style="display:none;">${initials}</span>
    `;
  }
  return `<span class="${fallbackClass}">${initials}</span>`;
}

function showToast(message) {
  const toastEl = document.getElementById('kuriToast');
  const toastBody = document.getElementById('kuriToastBody');
  if (!toastEl || !toastBody) return;
  toastBody.textContent = message;
  const toast = bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 2600 });
  toast.show();
}

function getVisibleMonths() {
  if (state.isAdminPage && state.isAuthenticatedAdmin) {
    return state.months;
  }
  const currentYM = getCurrentYearMonth();
  return state.months.filter((m) => m.year_month <= currentYM);
}

function resolveDefaultMonthNo(visibleMonths) {
  if (!visibleMonths.length) return null;
  const currentYM = getCurrentYearMonth();
  const exactCurrent = visibleMonths.find((m) => m.year_month === currentYM);
  if (exactCurrent) return exactCurrent.month_no;
  return visibleMonths[visibleMonths.length - 1].month_no;
}

// ============================================================================
// Data Fetching & Realtime Subscription
// ============================================================================
async function loadAllData() {
  if (!supabase) return;

  const [membersRes, monthsRes, paymentsRes] = await Promise.all([
    supabase.from('members').select('*').order('created_at', { ascending: true }),
    supabase.from('months').select('*').order('month_no', { ascending: true }),
    supabase.from('payments').select('*'),
  ]);

  if (membersRes.error) throw membersRes.error;
  if (monthsRes.error) throw monthsRes.error;
  if (paymentsRes.error) throw paymentsRes.error;

  state.members = membersRes.data || [];
  state.months = monthsRes.data || [];
  state.payments = paymentsRes.data || [];

  const visibleMonths = getVisibleMonths();
  if (
    state.selectedMonthNo === null ||
    !visibleMonths.some((m) => m.month_no === state.selectedMonthNo)
  ) {
    state.selectedMonthNo = resolveDefaultMonthNo(visibleMonths);
  }
}

function subscribeToRealtime() {
  if (!supabase || state.realtimeChannel) return;

  state.realtimeChannel = supabase
    .channel('kuri-live-sync')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'payments' },
      async () => {
        await refreshPaymentsOnly();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'months' },
      async () => {
        await refreshMonthsOnly();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'members' },
      async () => {
        await refreshMembersOnly();
      }
    )
    .subscribe();
}

async function refreshPaymentsOnly() {
  if (!supabase) return;
  const { data, error } = await supabase.from('payments').select('*');
  if (!error && data) {
    state.payments = data;
    renderApp();
  }
}

async function refreshMonthsOnly() {
  if (!supabase) return;
  const { data, error } = await supabase
    .from('months')
    .select('*')
    .order('month_no', { ascending: true });
  if (!error && data) {
    state.months = data;
    renderApp();
  }
}

async function refreshMembersOnly() {
  if (!supabase) return;
  const { data, error } = await supabase
    .from('members')
    .select('*')
    .order('created_at', { ascending: true });
  if (!error && data) {
    state.members = data;
    renderApp();
  }
}

// ============================================================================
// UI Rendering
// ============================================================================
function renderApp() {
  updateNavActiveStates();

  const membersSection = document.getElementById('sectionMembers');
  const paymentsSection = document.getElementById('sectionPayments');
  if (!membersSection || !paymentsSection) return;

  if (state.activeTab === 'members') {
    membersSection.classList.remove('d-none');
    paymentsSection.classList.add('d-none');
    renderMembersView();
  } else {
    membersSection.classList.add('d-none');
    paymentsSection.classList.remove('d-none');
    renderMonthlyPaymentsView();
  }

  renderWinnerHistory();
}

function updateNavActiveStates() {
  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    const tab = btn.getAttribute('data-nav-tab');
    btn.classList.toggle('active', tab === state.activeTab);
  });
}

function renderMembersView() {
  const canEdit = state.isAdminPage && state.isAuthenticatedAdmin;
  const addBtn = document.getElementById('btnOpenAddMember');
  if (addBtn) {
    addBtn.classList.toggle('d-none', !canEdit);
  }

  // KPI Metrics
  const totalCollected = state.payments.filter((p) => p.is_paid).length * KURI_CONFIG.MONTHLY_CONTRIBUTION;
  const completedDraws = state.months.filter((m) => Boolean(m.winner_name)).length;

  const kpiMembersCount = document.getElementById('kpiMembersCount');
  const kpiTotalCollected = document.getElementById('kpiTotalCollected');
  const kpiDrawsCompleted = document.getElementById('kpiDrawsCompleted');

  if (kpiMembersCount) {
    kpiMembersCount.textContent = `${state.members.length} / ${KURI_CONFIG.TOTAL_MEMBERS}`;
  }
  if (kpiTotalCollected) {
    kpiTotalCollected.textContent = formatCurrency(totalCollected);
  }
  if (kpiDrawsCompleted) {
    kpiDrawsCompleted.textContent = `${completedDraws} / ${KURI_CONFIG.TOTAL_MONTHS}`;
  }

  const grid = document.getElementById('membersGrid');
  if (!grid) return;

  if (!state.members.length) {
    grid.innerHTML = `
      <div class="col-12">
        <div class="kuri-card text-center py-5">
          <i class="bi bi-people fs-1 text-secondary d-block mb-2"></i>
          <h5 class="fw-semibold mb-1">No Members Added Yet</h5>
          <p class="mb-0" style="color: var(--kuri-gray-muted);">
            ${canEdit ? 'Click "+ Add Member" to enroll the 10 Kuri members.' : 'Members will appear here once the admin adds them.'}
          </p>
        </div>
      </div>
    `;
    return;
  }

  // Precompute stats per member
  const paidCountByMember = new Map();
  state.payments.forEach((p) => {
    if (p.is_paid) {
      paidCountByMember.set(p.member_id, (paidCountByMember.get(p.member_id) || 0) + 1);
    }
  });

  const winnerMonthByMemberId = new Map();
  const winnerMonthByName = new Map();
  const currentYM = getCurrentYearMonth();
  state.months.forEach((m) => {
    const isVisibleForPublic = canEdit || m.year_month <= currentYM;
    if (m.winner_name && isVisibleForPublic) {
      if (m.winner_member_id) {
        winnerMonthByMemberId.set(m.winner_member_id, m.label);
      }
      winnerMonthByName.set(m.winner_name.trim().toLowerCase(), m.label);
    }
  });

  grid.innerHTML = state.members
    .map((member) => {
      const paidMonths = paidCountByMember.get(member.id) || 0;
      const totalPaid = paidMonths * KURI_CONFIG.MONTHLY_CONTRIBUTION;
      const wonMonth =
        winnerMonthByMemberId.get(member.id) ||
        winnerMonthByName.get(member.name.trim().toLowerCase()) ||
        null;

      const prizeBadge = wonMonth
        ? `<span class="badge-paid"><i class="bi bi-trophy-fill"></i> Winner - ${escapeHtml(wonMonth)}</span>`
        : `<span class="badge-pending">Pending Draw</span>`;

      const adminActions = canEdit
        ? `
          <div class="d-flex gap-2 mt-3 pt-3" style="border-top: 1px solid var(--kuri-border-soft);">
            <button
              type="button"
              class="btn btn-royal btn-sm flex-fill"
              data-action="edit-member"
              data-member-id="${escapeHtml(member.id)}"
            >
              <i class="bi bi-pencil-square me-1"></i> Edit
            </button>
            <button
              type="button"
              class="btn btn-outline-royal btn-sm flex-fill"
              data-action="delete-member"
              data-member-id="${escapeHtml(member.id)}"
            >
              <i class="bi bi-trash3 me-1"></i> Delete
            </button>
          </div>
        `
        : '';

      return `
        <div class="col-12 col-md-6 col-xl-4">
          <div class="kuri-card kuri-card-hover h-100 d-flex flex-column justify-content-between">
            <div>
              <div class="d-flex align-items-center gap-3 mb-3">
                ${renderAvatarHtml(member, member.photo_url, 'sm')}
                <div class="min-w-0 flex-grow-1">
                  <h6 class="fw-bold mb-0 text-truncate">${escapeHtml(member.name)}</h6>
                  <div class="small tabular-nums" style="color: var(--kuri-gray-muted);">
                    <i class="bi bi-telephone me-1"></i>${escapeHtml(member.phone)}
                  </div>
                </div>
              </div>

              <div class="row g-2 mb-3">
                <div class="col-6">
                  <div class="p-2 rounded-3" style="background: rgba(11, 11, 12, 0.55); border: 1px solid var(--kuri-border-soft);">
                    <div class="small" style="color: var(--kuri-gray-muted); font-size: 0.72rem;">Months Paid</div>
                    <div class="fw-bold tabular-nums">${paidMonths} / ${KURI_CONFIG.TOTAL_MONTHS}</div>
                  </div>
                </div>
                <div class="col-6">
                  <div class="p-2 rounded-3" style="background: rgba(11, 11, 12, 0.55); border: 1px solid var(--kuri-border-soft);">
                    <div class="small" style="color: var(--kuri-gray-muted); font-size: 0.72rem;">Total Paid</div>
                    <div class="fw-bold tabular-nums" style="color: var(--kuri-lime);">${formatCurrency(totalPaid)}</div>
                  </div>
                </div>
              </div>

              <div class="d-flex align-items-center justify-content-between">
                <span class="small" style="color: var(--kuri-gray-muted);">Prize Status</span>
                ${prizeBadge}
              </div>
            </div>
            ${adminActions}
          </div>
        </div>
      `;
    })
    .join('');
}

function renderMonthlyPaymentsView() {
  const canEdit = state.isAdminPage && state.isAuthenticatedAdmin;
  const visibleMonths = getVisibleMonths();

  const tabsContainer = document.getElementById('monthTabsContainer');
  const activeMonthPanel = document.getElementById('activeMonthPanel');
  const preStartAlert = document.getElementById('preStartAlert');

  if (!tabsContainer || !activeMonthPanel || !preStartAlert) return;

  if (!visibleMonths.length) {
    tabsContainer.innerHTML = '';
    activeMonthPanel.classList.add('d-none');
    preStartAlert.classList.remove('d-none');
    return;
  }

  preStartAlert.classList.add('d-none');
  activeMonthPanel.classList.remove('d-none');

  if (
    state.selectedMonthNo === null ||
    !visibleMonths.some((m) => m.month_no === state.selectedMonthNo)
  ) {
    state.selectedMonthNo = resolveDefaultMonthNo(visibleMonths);
  }

  // Render Month Tabs
  tabsContainer.innerHTML = visibleMonths
    .map((m) => {
      const isActive = m.month_no === state.selectedMonthNo;
      const hasWinner = Boolean(m.winner_name);
      return `
        <button
          type="button"
          class="month-tab-btn ${isActive ? 'active' : ''}"
          data-month-no="${m.month_no}"
        >
          <span>${escapeHtml(m.label)}</span>
          ${hasWinner ? '<i class="bi bi-trophy-fill"></i>' : ''}
        </button>
      `;
    })
    .join('');

  const selectedMonth = visibleMonths.find((m) => m.month_no === state.selectedMonthNo);
  if (!selectedMonth) return;

  // Month Payments Lookup
  const monthPayments = state.payments.filter((p) => p.month_no === selectedMonth.month_no);
  const paymentByMemberId = new Map(monthPayments.map((p) => [p.member_id, p]));

  const paidCount = monthPayments.filter((p) => p.is_paid).length;
  const collectedAmount = paidCount * KURI_CONFIG.MONTHLY_CONTRIBUTION;
  const progressPct = Math.min(
    100,
    Math.round((collectedAmount / KURI_CONFIG.TOTAL_POOL) * 100)
  );

  // Month Header Bar
  const titleEl = document.getElementById('selectedMonthLabel');
  const dueEl = document.getElementById('selectedMonthDueDate');
  const drawEl = document.getElementById('selectedMonthDrawDate');
  const summaryEl = document.getElementById('selectedMonthProgressText');
  const barEl = document.getElementById('selectedMonthProgressBar');

  if (titleEl) titleEl.textContent = selectedMonth.label;
  if (dueEl) dueEl.textContent = formatDateDisplay(selectedMonth.due_date);
  if (drawEl) drawEl.textContent = formatDateDisplay(selectedMonth.draw_date);
  if (summaryEl) {
    summaryEl.textContent = `${paidCount} / ${KURI_CONFIG.TOTAL_MEMBERS} Paid (${formatCurrency(
      collectedAmount
    )} / ${formatCurrency(KURI_CONFIG.TOTAL_POOL)})`;
  }
  if (barEl) {
    barEl.style.width = `${progressPct}%`;
    barEl.setAttribute('aria-valuenow', String(progressPct));
  }

  // Prize Winner Section
  renderMonthWinnerCard(selectedMonth, canEdit);

  // Payments Table
  const tbody = document.getElementById('paymentsTableBody');
  if (!tbody) return;

  if (!state.members.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="text-center py-4" style="color: var(--kuri-gray-muted);">
          No members found. Add members in the Members tab to track monthly payments.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = state.members
    .map((member) => {
      const payment = paymentByMemberId.get(member.id);
      const isPaid = Boolean(payment?.is_paid);
      const paidDate = payment?.paid_date ? formatDateDisplay(payment.paid_date) : '—';

      const statusBadge = isPaid
        ? `<span class="badge-paid"><i class="bi bi-check-circle-fill"></i> Paid</span>`
        : `<span class="badge-pending">Pending</span>`;

      return `
        <tr>
          <td>
            <div class="d-flex align-items-center gap-2">
              ${renderAvatarHtml(member, member.photo_url, 'sm')}
              <div>
                <div class="fw-semibold">${escapeHtml(member.name)}</div>
                <div class="small tabular-nums d-md-none" style="color: var(--kuri-gray-muted);">
                  ${escapeHtml(member.phone)}
                </div>
              </div>
            </div>
          </td>
          <td class="fw-semibold tabular-nums">${formatCurrency(KURI_CONFIG.MONTHLY_CONTRIBUTION)}</td>
          <td>
            <input
              type="checkbox"
              class="kuri-checkbox"
              data-action="toggle-payment"
              data-member-id="${escapeHtml(member.id)}"
              data-month-no="${selectedMonth.month_no}"
              aria-label="Mark ${escapeHtml(member.name)} as paid for ${escapeHtml(selectedMonth.label)}"
              ${isPaid ? 'checked' : ''}
              ${canEdit ? '' : 'disabled'}
            />
          </td>
          <td class="tabular-nums" style="color: var(--kuri-gray-light);">${paidDate}</td>
          <td>${statusBadge}</td>
        </tr>
      `;
    })
    .join('');
}

function renderMonthWinnerCard(selectedMonth, canEdit) {
  const displayEl = document.getElementById('monthWinnerDisplay');
  const adminFormWrap = document.getElementById('monthWinnerAdminWrap');
  const selectEl = document.getElementById('winnerMemberSelect');
  const customInputEl = document.getElementById('winnerCustomNameInput');

  if (displayEl) {
    if (selectedMonth.winner_name) {
      const matchedMember = findWinnerMember(selectedMonth);
      displayEl.innerHTML = `
        <div class="d-flex align-items-center gap-3">
          ${renderAvatarHtml(selectedMonth.winner_name, matchedMember?.photo_url, 'sm')}
          <div>
            <div class="small text-uppercase fw-semibold" style="color: var(--kuri-lime); letter-spacing: 0.05em;">
              <i class="bi bi-trophy-fill me-1"></i> Prize Winner (${formatCurrency(KURI_CONFIG.TOTAL_POOL)})
            </div>
            <div class="fs-5 fw-bold text-white">${escapeHtml(selectedMonth.winner_name)}</div>
          </div>
        </div>
      `;
    } else {
      displayEl.innerHTML = `
        <div class="d-flex align-items-center gap-3">
          <span class="member-avatar-fallback"><i class="bi bi-hourglass-split"></i></span>
          <div>
            <div class="small text-uppercase fw-semibold" style="color: var(--kuri-gray-muted); letter-spacing: 0.05em;">
              Prize Winner
            </div>
            <div class="fw-semibold" style="color: var(--kuri-gray-light);">
              Pending Draw (${formatDateDisplay(selectedMonth.draw_date)})
            </div>
          </div>
        </div>
      `;
    }
  }

  if (adminFormWrap) {
    adminFormWrap.classList.toggle('d-none', !canEdit);
  }

  if (canEdit && selectEl && customInputEl) {
    const optionsHtml = [
      '<option value="">-- Select Member --</option>',
      ...state.members.map(
        (m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`
      ),
    ].join('');
    selectEl.innerHTML = optionsHtml;
    selectEl.value = selectedMonth.winner_member_id || '';
    customInputEl.value = selectedMonth.winner_name || '';
  }
}

function findWinnerMember(month) {
  if (!month) return null;
  if (month.winner_member_id) {
    const byId = state.members.find((m) => m.id === month.winner_member_id);
    if (byId) return byId;
  }
  if (month.winner_name) {
    const normalized = month.winner_name.trim().toLowerCase();
    return state.members.find((m) => m.name.trim().toLowerCase() === normalized) || null;
  }
  return null;
}

function renderWinnerHistory() {
  const tbody = document.getElementById('winnerHistoryTableBody');
  if (!tbody) return;

  const canEdit = state.isAdminPage && state.isAuthenticatedAdmin;
  const currentYM = getCurrentYearMonth();

  // Show months that are either completed (have a winner) or unlocked up to currentYM (or all for admin)
  const historyMonths = state.months.filter((m) => canEdit || m.year_month <= currentYM);

  if (!historyMonths.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" class="text-center py-4" style="color: var(--kuri-gray-muted);">
          Winner history will appear here once Kuri draws begin in Jan 2027.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = historyMonths
    .map((m) => {
      const hasWinner = Boolean(m.winner_name);
      const winnerMember = hasWinner ? findWinnerMember(m) : null;
      const winnerCell = hasWinner
        ? `
          <div class="d-flex align-items-center gap-2">
            ${renderAvatarHtml(m.winner_name, winnerMember?.photo_url, 'sm')}
            <span class="fw-semibold text-white">${escapeHtml(m.winner_name)}</span>
          </div>
        `
        : `<span style="color: var(--kuri-gray-muted);">Awaiting Draw</span>`;

      const statusBadge = hasWinner
        ? `<span class="badge-paid"><i class="bi bi-trophy-fill"></i> Awarded</span>`
        : `<span class="badge-pending">Pending</span>`;

      return `
        <tr>
          <td class="fw-semibold">${escapeHtml(m.label)}</td>
          <td class="tabular-nums" style="color: var(--kuri-gray-light);">${formatDateDisplay(m.draw_date)}</td>
          <td>${winnerCell}</td>
          <td>${statusBadge}</td>
        </tr>
      `;
    })
    .join('');
}

// ============================================================================
// Winner Celebration Popup (Public View)
// ============================================================================
function maybeShowWinnerCelebration() {
  if (state.isAdminPage || state.celebrationShown) return;

  const currentYM = getCurrentYearMonth();
  const monthsWithWinner = state.months
    .filter((m) => m.year_month <= currentYM && Boolean(m.winner_name))
    .sort((a, b) => b.month_no - a.month_no);

  if (!monthsWithWinner.length) return;

  const latestWinnerMonth = monthsWithWinner[0];
  const matchedMember = findWinnerMember(latestWinnerMonth);

  const headingEl = document.getElementById('celebrationHeading');
  const avatarWrap = document.getElementById('celebrationAvatarWrap');
  const winnerNameEl = document.getElementById('celebrationWinnerName');
  const prizeAmountEl = document.getElementById('celebrationPrizeAmount');
  const drawDateEl = document.getElementById('celebrationDrawDate');
  const modalEl = document.getElementById('winnerCelebrationModal');

  if (!modalEl || !headingEl || !avatarWrap || !winnerNameEl || !prizeAmountEl) return;

  headingEl.textContent = `🎉 Congratulations — ${latestWinnerMonth.label} Winner!`;
  avatarWrap.innerHTML = renderAvatarHtml(
    latestWinnerMonth.winner_name,
    matchedMember?.photo_url,
    'lg'
  );
  winnerNameEl.textContent = latestWinnerMonth.winner_name;
  prizeAmountEl.textContent = formatCurrency(KURI_CONFIG.TOTAL_POOL);
  if (drawDateEl) {
    drawDateEl.textContent = `Draw Date: ${formatDateDisplay(latestWinnerMonth.draw_date)}`;
  }

  state.celebrationShown = true;
  const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  modal.show();
}

// ============================================================================
// Admin CRUD Actions
// ============================================================================
function openAddMemberModal() {
  const form = document.getElementById('memberForm');
  if (!form) return;
  form.reset();
  document.getElementById('memberFormId').value = '';
  document.getElementById('memberExistingPhotoUrl').value = '';
  document.getElementById('memberModalTitle').textContent = 'Add Kuri Member';
  document.getElementById('memberPhotoPreviewWrap').innerHTML = '';
  bootstrap.Modal.getOrCreateInstance(document.getElementById('memberModal')).show();
}

function openEditMemberModal(memberId) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return;

  document.getElementById('memberFormId').value = member.id;
  document.getElementById('memberNameInput').value = member.name;
  document.getElementById('memberPhoneInput').value = member.phone;
  document.getElementById('memberExistingPhotoUrl').value = member.photo_url || '';
  document.getElementById('memberPhotoInput').value = '';
  document.getElementById('memberModalTitle').textContent = 'Edit Member';

  const previewWrap = document.getElementById('memberPhotoPreviewWrap');
  previewWrap.innerHTML = member.photo_url
    ? `<div class="d-flex align-items-center gap-2 mt-2">${renderAvatarHtml(
        member,
        member.photo_url,
        'sm'
      )}<span class="small" style="color: var(--kuri-gray-muted);">Current photo</span></div>`
    : '';

  bootstrap.Modal.getOrCreateInstance(document.getElementById('memberModal')).show();
}

async function uploadMemberPhoto(file) {
  if (!file || !supabase) return null;
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || 'jpg'}`;

  const { error: uploadError } = await supabase.storage
    .from(KURI_CONFIG.STORAGE_BUCKET)
    .upload(fileName, file, { cacheControl: '3600', upsert: false });

  if (uploadError) throw uploadError;

  const { data: publicUrlData } = supabase.storage
    .from(KURI_CONFIG.STORAGE_BUCKET)
    .getPublicUrl(fileName);

  return publicUrlData?.publicUrl || null;
}

async function handleMemberFormSubmit(event) {
  event.preventDefault();
  if (!supabase || !state.isAuthenticatedAdmin) return;

  const submitBtn = document.getElementById('btnSaveMember');
  const memberId = document.getElementById('memberFormId').value.trim();
  const name = document.getElementById('memberNameInput').value.trim();
  const phone = document.getElementById('memberPhoneInput').value.trim();
  const existingPhotoUrl = document.getElementById('memberExistingPhotoUrl').value.trim();
  const fileInput = document.getElementById('memberPhotoInput');
  const file = fileInput?.files?.[0] || null;

  if (!name || !phone) {
    showToast('Please enter both name and phone number.');
    return;
  }

  try {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving...';

    let photoUrl = existingPhotoUrl || null;
    if (file) {
      photoUrl = await uploadMemberPhoto(file);
    }

    if (memberId) {
      const { error } = await supabase
        .from('members')
        .update({ name, phone, photo_url: photoUrl })
        .eq('id', memberId);
      if (error) throw error;
      showToast('Member updated successfully.');
    } else {
      const { error } = await supabase
        .from('members')
        .insert([{ name, phone, photo_url: photoUrl }]);
      if (error) throw error;
      showToast('Member added successfully.');
    }

    bootstrap.Modal.getOrCreateInstance(document.getElementById('memberModal')).hide();
    await refreshMembersOnly();
  } catch (err) {
    console.error('Save member error:', err);
    showToast(`Failed to save member: ${err.message}`);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Save Member';
  }
}

function openDeleteMemberModal(memberId) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return;
  state.deletingMemberId = memberId;
  const nameEl = document.getElementById('deleteMemberName');
  if (nameEl) nameEl.textContent = member.name;
  bootstrap.Modal.getOrCreateInstance(document.getElementById('deleteMemberModal')).show();
}

async function handleConfirmDeleteMember() {
  if (!supabase || !state.isAuthenticatedAdmin || !state.deletingMemberId) return;

  const confirmBtn = document.getElementById('btnConfirmDeleteMember');
  try {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Deleting...';

    const { error } = await supabase
      .from('members')
      .delete()
      .eq('id', state.deletingMemberId);

    if (error) throw error;

    bootstrap.Modal.getOrCreateInstance(document.getElementById('deleteMemberModal')).hide();
    state.deletingMemberId = null;
    showToast('Member deleted.');
    await loadAllData();
    renderApp();
  } catch (err) {
    console.error('Delete member error:', err);
    showToast(`Delete failed: ${err.message}`);
  } finally {
    confirmBtn.disabled = false;
    confirmBtn.textContent = 'Delete Member';
  }
}

async function handleTogglePayment(checkbox) {
  if (!supabase || !state.isAuthenticatedAdmin) {
    checkbox.checked = !checkbox.checked;
    return;
  }

  const memberId = checkbox.getAttribute('data-member-id');
  const monthNo = Number(checkbox.getAttribute('data-month-no'));
  const isPaid = checkbox.checked;
  const paidDate = isPaid ? getTodayDateString() : null;

  checkbox.disabled = true;
  try {
    const { error } = await supabase.from('payments').upsert(
      {
        month_no: monthNo,
        member_id: memberId,
        is_paid: isPaid,
        paid_date: paidDate,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'month_no,member_id' }
    );

    if (error) throw error;

    const member = state.members.find((m) => m.id === memberId);
    const label = member ? member.name : 'Member';
    showToast(isPaid ? `Marked ${label} as Paid (${paidDate})` : `Marked ${label} as Pending`);
    await refreshPaymentsOnly();
  } catch (err) {
    console.error('Payment toggle error:', err);
    checkbox.checked = !isPaid;
    showToast(`Failed to update payment: ${err.message}`);
  } finally {
    checkbox.disabled = false;
  }
}

async function handleSaveWinner(event) {
  event.preventDefault();
  if (!supabase || !state.isAuthenticatedAdmin || state.selectedMonthNo === null) return;

  const selectEl = document.getElementById('winnerMemberSelect');
  const customInputEl = document.getElementById('winnerCustomNameInput');
  const saveBtn = document.getElementById('btnSaveWinner');

  const selectedMemberId = selectEl?.value || null;
  let winnerName = customInputEl?.value.trim() || '';

  if (!winnerName && selectedMemberId) {
    const m = state.members.find((item) => item.id === selectedMemberId);
    if (m) winnerName = m.name;
  }

  try {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    const { error } = await supabase
      .from('months')
      .update({
        winner_name: winnerName || null,
        winner_member_id: selectedMemberId || null,
        updated_at: new Date().toISOString(),
      })
      .eq('month_no', state.selectedMonthNo);

    if (error) throw error;

    showToast(winnerName ? `Saved winner: ${winnerName}` : 'Cleared winner for this month');
    await refreshMonthsOnly();
  } catch (err) {
    console.error('Save winner error:', err);
    showToast(`Failed to save winner: ${err.message}`);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save Winner';
  }
}

// ============================================================================
// Admin Authentication Flow
// ============================================================================
function showAdminLogin(errorMsg = '') {
  const loginSection = document.getElementById('adminLoginSection');
  const dashboardSection = document.getElementById('adminDashboardSection');
  const errorBox = document.getElementById('loginErrorAlert');

  if (loginSection) loginSection.classList.remove('d-none');
  if (dashboardSection) dashboardSection.classList.add('d-none');

  if (errorBox) {
    if (errorMsg) {
      errorBox.textContent = errorMsg;
      errorBox.classList.remove('d-none');
    } else {
      errorBox.classList.add('d-none');
    }
  }
}

function showAdminDashboard() {
  const loginSection = document.getElementById('adminLoginSection');
  const dashboardSection = document.getElementById('adminDashboardSection');
  if (loginSection) loginSection.classList.add('d-none');
  if (dashboardSection) dashboardSection.classList.remove('d-none');
}

async function handleAdminLoginSubmit(event) {
  event.preventDefault();
  if (!supabase) return;

  const email = document.getElementById('loginEmailInput').value.trim();
  const password = document.getElementById('loginPasswordInput').value;
  const submitBtn = document.getElementById('btnAdminLogin');
  const errorBox = document.getElementById('loginErrorAlert');

  if (errorBox) errorBox.classList.add('d-none');

  try {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    if (data?.user?.email !== KURI_CONFIG.ADMIN_EMAIL) {
      await supabase.auth.signOut();
      throw new Error(`Access restricted to admin (${KURI_CONFIG.ADMIN_EMAIL}).`);
    }

    state.isAuthenticatedAdmin = true;
    showAdminDashboard();
    await loadAllData();
    renderApp();
    subscribeToRealtime();
  } catch (err) {
    showAdminLogin(err.message || 'Invalid email or password.');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Sign In to Admin';
  }
}

async function handleAdminLogout() {
  if (!supabase) return;
  await supabase.auth.signOut();
  state.isAuthenticatedAdmin = false;
  showAdminLogin();
}

// ============================================================================
// Event Binding & Bootstrapping
// ============================================================================
function bindGlobalEvents() {
  // Sidebar & Mobile Nav Switching
  document.addEventListener('click', (e) => {
    const navBtn = e.target.closest('[data-nav-tab]');
    if (navBtn) {
      state.activeTab = navBtn.getAttribute('data-nav-tab');
      renderApp();

      const offcanvasEl = document.getElementById('mobileSidebarDrawer');
      if (offcanvasEl) {
        const instance = bootstrap.Offcanvas.getInstance(offcanvasEl);
        if (instance) instance.hide();
      }
      return;
    }

    const monthBtn = e.target.closest('[data-month-no]');
    if (monthBtn) {
      state.selectedMonthNo = Number(monthBtn.getAttribute('data-month-no'));
      renderMonthlyPaymentsView();
      return;
    }

    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;

    const action = actionBtn.getAttribute('data-action');
    const memberId = actionBtn.getAttribute('data-member-id');
    if (action === 'edit-member' && memberId) {
      openEditMemberModal(memberId);
    } else if (action === 'delete-member' && memberId) {
      openDeleteMemberModal(memberId);
    }
  });

  // Payment Checkbox Toggle
  document.addEventListener('change', (e) => {
    const checkbox = e.target.closest('[data-action="toggle-payment"]');
    if (checkbox) {
      handleTogglePayment(checkbox);
    }

    if (e.target.id === 'winnerMemberSelect') {
      const selectedId = e.target.value;
      const customInput = document.getElementById('winnerCustomNameInput');
      if (selectedId && customInput) {
        const member = state.members.find((m) => m.id === selectedId);
        if (member) customInput.value = member.name;
      }
    }
  });

  // Admin-specific listeners
  document.getElementById('btnOpenAddMember')?.addEventListener('click', openAddMemberModal);
  document.getElementById('memberForm')?.addEventListener('submit', handleMemberFormSubmit);
  document
    .getElementById('btnConfirmDeleteMember')
    ?.addEventListener('click', handleConfirmDeleteMember);
  document.getElementById('winnerForm')?.addEventListener('submit', handleSaveWinner);
  document.getElementById('adminLoginForm')?.addEventListener('submit', handleAdminLoginSubmit);
  document.querySelectorAll('[data-action="admin-logout"]').forEach((btn) => {
    btn.addEventListener('click', handleAdminLogout);
  });
}

function showConfigMissingBanner() {
  const banner = document.getElementById('configWarningBanner');
  if (banner) banner.classList.remove('d-none');
}

export async function initApp({ isAdminPage = false } = {}) {
  state.isAdminPage = isAdminPage;
  bindGlobalEvents();

  if (!isSupabaseConfigured()) {
    showConfigMissingBanner();
    if (isAdminPage) {
      showAdminLogin('Configure SUPABASE_URL and SUPABASE_ANON_KEY in js/config.js first.');
    }
    return;
  }

  if (isAdminPage) {
    const emailInput = document.getElementById('loginEmailInput');
    if (emailInput && !emailInput.value) {
      emailInput.value = KURI_CONFIG.ADMIN_EMAIL;
    }

    const { data } = await supabase.auth.getSession();
    const session = data?.session;

    if (session?.user?.email === KURI_CONFIG.ADMIN_EMAIL) {
      state.isAuthenticatedAdmin = true;
      showAdminDashboard();
      await loadAllData();
      renderApp();
      subscribeToRealtime();
    } else {
      if (session) await supabase.auth.signOut();
      showAdminLogin();
    }
  } else {
    try {
      await loadAllData();
      renderApp();
      subscribeToRealtime();
      maybeShowWinnerCelebration();
    } catch (err) {
      console.error('Initialization error:', err);
      showToast('Unable to load Kuri data. Check Supabase setup.');
    }
  }
}
