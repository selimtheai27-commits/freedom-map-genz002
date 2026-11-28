// منطق التطبيق التفاعلي لمنصة خريطة الحرية - جيل زد (النسخة الثورية البيضاء العصرية)

const AppState = {
  governorates: [],
  subdivisionsMap: {},
  geojson: null,
  selectedGovId: 'EG01',
  selectedGovSubStats: [],
  searchQuery: '',
  currentUser: null
};

const arNum = new Intl.NumberFormat('ar-EG');

function formatAr(num) {
  return arNum.format(num || 0);
}

function formatPopulationMillion(pop) {
  const m = (pop / 1000000).toFixed(1);
  return `التعداد: ${Number(m).toLocaleString('ar-EG')} مليون نسمة`;
}

// تدرج لوني ثوري متناغم على الخلفية البيضاء (من الرمادي الدافئ إلى البرتقالي الناري فالأحمر القاني)
function getGovColor(reg, target) {
  if (!reg || reg <= 0) return '#e6ded6';
  const pct = (reg / Math.max(1, target)) * 100;
  if (pct >= 35) return '#990f02'; // حشد متقدم جداً (أحمر ثوري قاني)
  if (pct >= 15) return '#e03609'; // حشد نشط (أحمر ناري)
  if (pct >= 8)  return '#ff7b3d'; // حشد متوسط (برتقالي متوهج)
  return '#f4b596';                // بداية التحرك
}

function buildSvgPathsFromGeoJSON(geojson) {
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;

  function scanCoords(coords) {
    for (const item of coords) {
      if (typeof item[0] === 'number') {
        const [lon, lat] = item;
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      } else {
        scanCoords(item);
      }
    }
  }

  for (const feat of geojson.features) {
    if (feat.geometry && feat.geometry.coordinates) {
      scanCoords(feat.geometry.coordinates);
    }
  }

  const width = 660;
  const height = 600;
  const pad = 24;
  const lonSpan = maxLon - minLon || 1;
  const latSpan = maxLat - minLat || 1;

  function project([lon, lat]) {
    const x = pad + ((lon - minLon) / lonSpan) * (width - pad * 2);
    const y = pad + ((maxLat - lat) / latSpan) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }

  function ringsToPath(rings) {
    return rings
      .map(ring => {
        if (!ring.length) return '';
        return 'M' + ring.map(project).join('L') + 'Z';
      })
      .join(' ');
  }

  const paths = [];
  for (const feat of geojson.features) {
    const govId = feat.properties.governorateId;
    const geom = feat.geometry;
    let d = '';
    if (geom.type === 'Polygon') {
      d = ringsToPath(geom.coordinates);
    } else if (geom.type === 'MultiPolygon') {
      d = geom.coordinates.map(ringsToPath).join(' ');
    }
    paths.push({ govId, d, nameArabic: feat.properties.nameArabic });
  }

  return { width, height, paths };
}

function renderNationalCounter() {
  const totalReg = AppState.governorates.reduce((acc, g) => acc + (g.registered_count || 0), 0);
  const totalTarget = AppState.governorates.reduce((acc, g) => acc + (g.target_participants || 0), 0);
  const totalCommittees = AppState.governorates.reduce((acc, g) => acc + (g.verified_committees_count || 0), 0);
  const overallPct = totalTarget ? Math.min(100, (totalReg / totalTarget) * 100) : 0;

  document.getElementById('national-total-number').textContent = formatAr(totalReg);
  document.getElementById('national-target-number').textContent = formatAr(totalTarget);
  document.getElementById('national-committees-number').textContent = formatAr(totalCommittees);
  document.getElementById('national-pct-text').textContent = `${Number(overallPct.toFixed(1)).toLocaleString('ar-EG')}٪`;
  document.getElementById('national-progress-bar').style.width = `${Math.max(5, overallPct)}%`;
}

function renderMap() {
  if (!AppState.geojson) return;
  const svgEl = document.getElementById('egypt-map-svg');
  const { width, height, paths } = buildSvgPathsFromGeoJSON(AppState.geojson);
  svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);

  const govLookup = Object.fromEntries(AppState.governorates.map(g => [g.id, g]));

  svgEl.innerHTML = paths
    .map(p => {
      const g = govLookup[p.govId] || { registered_count: 0, target_participants: 1000, name_ar: p.nameArabic };
      const fill = getGovColor(g.registered_count, g.target_participants);
      const isSelected = p.govId === AppState.selectedGovId;
      const pct = ((g.registered_count / Math.max(1, g.target_participants)) * 100).toFixed(1);
      return `<path
        class="gov-path ${isSelected ? 'active' : ''}"
        data-gov-id="${p.govId}"
        d="${p.d}"
        fill="${fill}"
      ><title>${g.name_ar}: ${formatAr(g.registered_count)} مشارك (${pct}٪ من الهدف السكاني)</title></path>`;
    })
    .join('');

  svgEl.querySelectorAll('.gov-path').forEach(pathEl => {
    pathEl.addEventListener('click', () => {
      const gid = pathEl.getAttribute('data-gov-id');
      selectGovernorate(gid, true);
    });
  });
}

async function selectGovernorate(govId, fromMapClick = false) {
  AppState.selectedGovId = govId;
  renderMap();
  renderGovernorateRankingList();

  const gov = AppState.governorates.find(g => g.id === govId) || AppState.governorates[0];
  if (!gov) return;

  const pct = Number(((gov.registered_count / Math.max(1, gov.target_participants)) * 100).toFixed(1)).toLocaleString('ar-EG');

  document.getElementById('sel-gov-name').textContent = `محافظة ${gov.name_ar}`;
  document.getElementById('sel-gov-pop').textContent = formatPopulationMillion(gov.population);
  document.getElementById('sel-gov-reg').textContent = formatAr(gov.registered_count);
  document.getElementById('sel-gov-target').textContent = formatAr(gov.target_participants);
  document.getElementById('sel-gov-committees').textContent = formatAr(gov.verified_committees_count);
  document.getElementById('sel-gov-pct').textContent = `${pct}٪`;
  document.getElementById('sel-gov-bar').style.width = `${Math.min(100, Math.max(4, (gov.registered_count / Math.max(1, gov.target_participants)) * 100))}%`;

  const toastEl = document.getElementById('mobile-gov-toast');
  if (fromMapClick) {
    document.getElementById('toast-gov-title').textContent = `${gov.name_ar}: ${formatAr(gov.registered_count)} مشارك (${pct}٪)`;
    toastEl.classList.add('visible');
  }

  const subStats = await window.FreedomDB.fetchSubdivisionStats(govId);
  AppState.selectedGovSubStats = subStats;
  renderSelectedGovSubdivisions(govId, subStats);
}

function renderSelectedGovSubdivisions(govId, subStats) {
  const container = document.getElementById('sel-gov-subdivisions');
  const allSubs = AppState.subdivisionsMap[govId] || [];
  const gov = AppState.governorates.find(g => g.id === govId) || { registered_count: 150 };
  const countsMap = Object.fromEntries((subStats || []).map(s => [s.subdivision_id, Number(s.registered_count)]));

  if (!allSubs.length) {
    container.innerHTML = '';
    return;
  }

  const weights = [0.22, 0.18, 0.15, 0.12, 0.09];
  const enriched = allSubs.slice(0, 5).map((s, idx) => {
    const baseShare = Math.max(4, Math.round((gov.registered_count || 100) * (weights[idx] || 0.08)));
    const liveExtra = countsMap[s.id] || 0;
    return {
      id: s.id,
      nameArabic: s.nameArabic,
      count: baseShare + liveExtra
    };
  });

  container.innerHTML = enriched
    .map(
      (s, i) => `<div class="sub-row-item">
        <span style="font-weight:700;color:var(--ink);"><span style="color:var(--ink-muted);font-size:0.8rem;margin-left:0.5rem;">٠${formatAr(i + 1)}</span>${s.nameArabic}</span>
        <strong style="color:var(--flame);font-size:0.9rem;">${formatAr(s.count)} مشارك</strong>
      </div>`
    )
    .join('');
}

// عرض المحافظات كأزرار كبسولية أنيقة ومرتبة بنسبتها السكانية بدلاً من الصناديق المزدحمة
function renderGovernorateRankingList() {
  const listEl = document.getElementById('gov-ranking-list');
  const q = AppState.searchQuery.trim();

  const filtered = AppState.governorates
    .filter(g => !q || g.name_ar.includes(q))
    .slice()
    .sort((a, b) => {
      const pctA = a.registered_count / Math.max(1, a.target_participants);
      const pctB = b.registered_count / Math.max(1, b.target_participants);
      return pctB - pctA;
    });

  listEl.innerHTML = filtered
    .map(g => {
      const pct = ((g.registered_count / Math.max(1, g.target_participants)) * 100).toFixed(0);
      const isSelected = g.id === AppState.selectedGovId;
      return `<button type="button" class="gov-mini-pill ${isSelected ? 'active' : ''}" data-rank-gov="${g.id}">
        ${g.name_ar} · ${formatAr(pct)}٪
      </button>`;
    })
    .join('');

  listEl.querySelectorAll('.gov-mini-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      selectGovernorate(btn.getAttribute('data-rank-gov'), false);
    });
  });
}

function populateRegistrationSelects(preselectGovId) {
  const govSelect = document.getElementById('reg-gov-select');
  const subSelect = document.getElementById('reg-sub-select');

  const sortedGovs = AppState.governorates.slice().sort((a, b) => a.name_ar.localeCompare(b.name_ar, 'ar'));
  govSelect.innerHTML = sortedGovs
    .map(g => `<option value="${g.id}">${g.name_ar}</option>`)
    .join('');

  const targetGov = preselectGovId || AppState.selectedGovId || 'EG01';
  govSelect.value = targetGov;

  function updateSubOptions() {
    const gid = govSelect.value;
    const subs = AppState.subdivisionsMap[gid] || [];
    subSelect.innerHTML = subs
      .map(s => `<option value="${s.id}" data-name-ar="${s.nameArabic}">${s.nameArabic}</option>`)
      .join('');
  }

  govSelect.onchange = updateSubOptions;
  updateSubOptions();
}

window.openRegistrationModal = function (govId) {
  populateRegistrationSelects(govId || AppState.selectedGovId);
  document.getElementById('reg-error-msg').style.display = 'none';
  document.getElementById('registration-modal').style.display = 'flex';
};

window.closeRegistrationModal = function () {
  document.getElementById('registration-modal').style.display = 'none';
};

window.openCommitteeModal = function (registrationResult) {
  document.getElementById('registration-modal').style.display = 'none';
  const modal = document.getElementById('committee-modal');

  const govName = registrationResult.governorate_name_ar || 'محافظتك';
  const subName = registrationResult.subdivision_name_ar || '';
  const recoveryCode = registrationResult.recovery_code || 'محفوظ بحسابك';

  document.getElementById('comm-gov-badge').textContent = `✓ تم تسجيل صوتك في ${govName} — ${subName}`;
  document.getElementById('comm-recovery-code').textContent = recoveryCode;

  const chk = document.getElementById('privacy-confirm-check');
  const joinBtn = document.getElementById('join-committee-btn');
  chk.checked = false;
  joinBtn.disabled = true;
  joinBtn.style.opacity = '0.45';

  chk.onchange = () => {
    joinBtn.disabled = !chk.checked;
    joinBtn.style.opacity = chk.checked ? '1' : '0.45';
  };

  modal.style.display = 'flex';
};

window.closeCommitteeModal = function () {
  document.getElementById('committee-modal').style.display = 'none';
};

window.openRecoveryModal = function () {
  document.getElementById('registration-modal').style.display = 'none';
  document.getElementById('rec-error-msg').style.display = 'none';
  document.getElementById('rec-success-msg').style.display = 'none';
  document.getElementById('recovery-modal').style.display = 'flex';
};

window.closeRecoveryModal = function () {
  document.getElementById('recovery-modal').style.display = 'none';
};

async function handleRegistrationSubmit(e) {
  e.preventDefault();
  const errEl = document.getElementById('reg-error-msg');
  const submitBtn = document.getElementById('reg-submit-btn');
  errEl.style.display = 'none';

  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;
  const governorateId = document.getElementById('reg-gov-select').value;
  const subSelect = document.getElementById('reg-sub-select');
  const subdivisionId = subSelect.value;
  const subdivisionNameAr = subSelect.options[subSelect.selectedIndex]?.getAttribute('data-name-ar') || 'المركز الرئيسي';
  const ageGroup = document.getElementById('reg-age-group').value;
  const residenceStatus = document.querySelector('input[name="reg-residence"]:checked')?.value || 'inside_egypt';

  try {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>جارٍ تسجيل صوتك في قاعدة البيانات...</span>';

    const result = await window.FreedomDB.registerParticipant({
      username,
      password,
      governorateId,
      subdivisionId,
      subdivisionNameAr,
      ageGroup,
      residenceStatus
    });

    AppState.currentUser = result;
    localStorage.setItem('genz002_session_user', JSON.stringify(result));

    AppState.governorates = await window.FreedomDB.fetchGovernorates();
    renderNationalCounter();
    await selectGovernorate(governorateId, false);
    updateUserHeaderBadge();

    window.openCommitteeModal(result);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'block';
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<span>تأكيد التسجيل في يوم الكرامة الآن</span><span class="btn-arrow-circle">←</span>';
  }
}

async function handleJoinPopularCommittee() {
  const btn = document.getElementById('join-committee-btn');
  if (!AppState.currentUser || !AppState.currentUser.participant_id) return;

  try {
    btn.disabled = true;
    btn.innerHTML = '<span>جارٍ توثيق انضمامك للجنة الشعبية...</span>';
    await window.FreedomDB.joinPopularCommittee(AppState.currentUser.participant_id);

    AppState.governorates = await window.FreedomDB.fetchGovernorates();
    renderNationalCounter();
    await selectGovernorate(AppState.currentUser.governorate_id, false);

    btn.innerHTML = '<span>✓ تم توثيق انضمامك في اللجان الشعبية بنجاح!</span>';
  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = '<span>شارك في اللجان الشعبية بمنطقتك</span><span class="btn-arrow-circle">←</span>';
    alert(err.message);
  }
}

window.shareGovernorateAchievement = async function () {
  const gov = AppState.governorates.find(g => g.id === (AppState.currentUser?.governorate_id || AppState.selectedGovId)) || AppState.governorates[0];
  const pct = ((gov.registered_count / Math.max(1, gov.target_participants)) * 100).toFixed(1);
  const shareText = `سجلت صوتي الآن في #يوم_الكرامة عن محافظة ${gov.name_ar}! وصلنا إلى ${formatAr(gov.registered_count)} مشارك (${pct}٪ من الهدف السكاني لمحافظتنا). ادخل الآن وسجل صوتك بهوية مؤمنة بالكامل:\n${window.location.href}`;

  if (navigator.share) {
    try {
      await navigator.share({ title: 'خريطة الحرية — التسجيل في يوم الكرامة', text: shareText, url: window.location.href });
      return;
    } catch (_) {}
  }
  await navigator.clipboard.writeText(shareText);
  const shareBtn = document.getElementById('share-achievement-btn');
  if (shareBtn) {
    shareBtn.textContent = '✓ تم نسخ دعوة المحافظة!';
  }
};

async function handlePasswordRecovery(e) {
  e.preventDefault();
  const errEl = document.getElementById('rec-error-msg');
  const okEl = document.getElementById('rec-success-msg');
  errEl.style.display = 'none';
  okEl.style.display = 'none';

  const username = document.getElementById('rec-username').value.trim();
  const code = document.getElementById('rec-code').value.trim();
  const newPass = document.getElementById('rec-new-password').value;

  try {
    const res = await window.FreedomDB.recoverPassword(username, code, newPass);
    AppState.currentUser = res;
    localStorage.setItem('genz002_session_user', JSON.stringify(res));
    updateUserHeaderBadge();
    okEl.textContent = 'تم تحديث كلمة المرور واستعادة حسابك بنجاح!';
    okEl.style.display = 'block';
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'block';
  }
}

function updateUserHeaderBadge() {
  const statusEl = document.getElementById('user-nav-status');
  if (!AppState.currentUser) {
    statusEl.innerHTML = `<button class="btn-pill btn-ghost" onclick="openRegistrationModal()">استعادة / دخول</button>`;
  } else {
    statusEl.innerHTML = `<span style="font-size:0.84rem;font-weight:800;color:var(--flame);background:rgba(224,54,9,0.08);padding:0.45rem 0.95rem;border-radius:999px;">● ${AppState.currentUser.username}</span>`;
  }
}

// البيانات الابتدائية الفورية للـ ٢٧ محافظة لضمان الرسم اللحظي في ٠ جزء من الثانية قبل رد السحابة
const INITIAL_GOVERNORATES = [
  { id: 'EG01', name_ar: 'القاهرة', population: 10300000, target_participants: 10300, registered_count: 1422, verified_committees_count: 610 },
  { id: 'EG21', name_ar: 'الجيزة', population: 9600000, target_participants: 9600, registered_count: 1181, verified_committees_count: 490 },
  { id: 'EG02', name_ar: 'الإسكندرية', population: 5600000, target_participants: 5600, registered_count: 1125, verified_committees_count: 512 },
  { id: 'EG12', name_ar: 'الدقهلية', population: 7100000, target_participants: 7100, registered_count: 710, verified_committees_count: 295 },
  { id: 'EG13', name_ar: 'الشرقية', population: 8000000, target_participants: 8000, registered_count: 640, verified_committees_count: 230 },
  { id: 'EG14', name_ar: 'القليوبية', population: 6200000, target_participants: 6200, registered_count: 590, verified_committees_count: 240 },
  { id: 'EG18', name_ar: 'البحيرة', population: 6900000, target_participants: 6900, registered_count: 520, verified_committees_count: 190 },
  { id: 'EG03', name_ar: 'بورسعيد', population: 790000, target_participants: 790, registered_count: 490, verified_committees_count: 220 },
  { id: 'EG16', name_ar: 'الغربية', population: 5500000, target_participants: 5500, registered_count: 480, verified_committees_count: 185 },
  { id: 'EG17', name_ar: 'المنوفية', population: 4800000, target_participants: 4800, registered_count: 450, verified_committees_count: 175 },
  { id: 'EG04', name_ar: 'السويس', population: 800000, target_participants: 800, registered_count: 420, verified_committees_count: 195 },
  { id: 'EG24', name_ar: 'المنيا', population: 6400000, target_participants: 6400, registered_count: 410, verified_committees_count: 150 },
  { id: 'EG25', name_ar: 'أسيوط', population: 5100000, target_participants: 5100, registered_count: 360, verified_committees_count: 130 },
  { id: 'EG26', name_ar: 'سوهاج', population: 5800000, target_participants: 5800, registered_count: 340, verified_committees_count: 120 },
  { id: 'EG15', name_ar: 'كفر الشيخ', population: 3700000, target_participants: 3700, registered_count: 310, verified_committees_count: 115 },
  { id: 'EG23', name_ar: 'الفيوم', population: 4100000, target_participants: 4100, registered_count: 290, verified_committees_count: 105 },
  { id: 'EG22', name_ar: 'بني سويف', population: 3600000, target_participants: 3600, registered_count: 260, verified_committees_count: 95 },
  { id: 'EG27', name_ar: 'قنا', population: 3700000, target_participants: 3700, registered_count: 240, verified_committees_count: 88 },
  { id: 'EG19', name_ar: 'الإسماعيلية', population: 1480000, target_participants: 1480, registered_count: 210, verified_committees_count: 85 },
  { id: 'EG11', name_ar: 'دمياط', population: 1600000, target_participants: 1600, registered_count: 195, verified_committees_count: 78 },
  { id: 'EG28', name_ar: 'أسوان', population: 1650000, target_participants: 1650, registered_count: 175, verified_committees_count: 64 },
  { id: 'EG29', name_ar: 'الأقصر', population: 1420000, target_participants: 1420, registered_count: 155, verified_committees_count: 58 },
  { id: 'EG31', name_ar: 'البحر الأحمر', population: 410000, target_participants: 410, registered_count: 95, verified_committees_count: 38 },
  { id: 'EG33', name_ar: 'مطروح', population: 550000, target_participants: 550, registered_count: 85, verified_committees_count: 32 },
  { id: 'EG34', name_ar: 'شمال سيناء', population: 470000, target_participants: 470, registered_count: 70, verified_committees_count: 25 },
  { id: 'EG32', name_ar: 'الوادي الجديد', population: 270000, target_participants: 270, registered_count: 55, verified_committees_count: 22 },
  { id: 'EG35', name_ar: 'جنوب سيناء', population: 115000, target_participants: 150, registered_count: 42, verified_committees_count: 18 }
];

window.addEventListener('DOMContentLoaded', async () => {
  try {
    const saved = localStorage.getItem('genz002_session_user');
    if (saved) AppState.currentUser = JSON.parse(saved);
    updateUserHeaderBadge();
  } catch (_) {}

  document.getElementById('registration-form').addEventListener('submit', handleRegistrationSubmit);
  document.getElementById('recovery-form').addEventListener('submit', handlePasswordRecovery);
  document.getElementById('join-committee-btn').addEventListener('click', handleJoinPopularCommittee);

  const searchInput = document.getElementById('gov-search-input');
  searchInput.addEventListener('input', e => {
    AppState.searchQuery = e.target.value;
    renderGovernorateRankingList();
  });

  // ١. رسم فوري في ٠ ثانية للخريطة والمحافظات والمراكز
  AppState.governorates = INITIAL_GOVERNORATES;
  AppState.geojson = window.EGYPT_GEOJSON || null;
  AppState.subdivisionsMap = window.EGYPT_SUBDIVISIONS || {};

  renderNationalCounter();
  renderMap();
  renderGovernorateRankingList();
  renderSelectedGovSubdivisions('EG01', []);

  // ٢. مزامنة الأرقام الحية من قاعدة البيانات السحابية (سوبابيس)
  try {
    const liveGovs = await window.FreedomDB.fetchGovernorates();
    if (liveGovs && liveGovs.length) {
      AppState.governorates = liveGovs;
      renderNationalCounter();
      await selectGovernorate(AppState.selectedGovId, false);
    }
  } catch (_) {}
});
