'use strict';
    const MONTHS = [
      'Январь','Февраль','Март','Апрель','Май','Июнь',
      'Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'
    ];
    const MONTHS_GEN = [
      'января','февраля','марта','апреля','мая','июня',
      'июля','августа','сентября','октября','ноября','декабря'
    ];

    const PATTERNS = {
      '2-2-day': ['day','day','off','off'],
      '2-2-dn':  ['day','night','off','off'],
      '4-dn':    ['day','night','off','off'],
      '3-3-day': ['day','day','day','off','off','off'],
      '4-2-day': ['day','day','day','day','off','off'],
      '5-2':     ['day8','day8','day8','day8','day8','off','off'],
      '1-3':     ['full','off','off','off'],
      '1-2':     ['full','off','off'],
      '15-15':   [...Array(15).fill('day'), ...Array(15).fill('off')]
    };

    const RU_HOLIDAYS = new Set([
      '01-01','01-02','01-03','01-04','01-05','01-06','01-07','01-08',
      '02-23','03-08','05-01','05-09','06-12','11-04'
    ]);

    // Официальная норма часов при 40-часовой неделе (Производственный календарь РФ)
    const RU_NORM_HOURS = {
      2026: [120, 152, 168, 175, 151, 167, 184, 168, 176, 176, 159, 176],
      2027: [120, 151, 176, 175, 152, 167, 176, 176, 176, 168, 159, 176]
    };

    function getMonthNorm(y, m, opts) {
      if (opts && opts.autoNorm && RU_NORM_HOURS[y]) {
        return RU_NORM_HOURS[y][m];
      }
      return (opts && opts.normHours) ? opts.normHours : 168;
    }

    function getPatternShiftType(y, m, d, startMs, seq) {
      const diff = Math.round((Date.UTC(y, m, d) - startMs) / 86400000);
      const idx = ((diff % seq.length) + seq.length) % seq.length;
      return seq[idx];
    }

    const OVERRIDE_CYCLE = [null, 'day', 'night', 'full', 'off'];

    const now = new Date();
    let viewYear = now.getFullYear();
    let viewMonth = now.getMonth();
    let activeBrush = 'cycle';
    let lastReportText = '';

    const toISO = (y, m, d) => `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const todayISO = toISO(now.getFullYear(), now.getMonth(), now.getDate());

    const DAY_MIN = 1440;
    const validTime = (value, fallback) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
    const fmtHours = minutes => (minutes / 60).toLocaleString('ru-RU', {maximumFractionDigits: 2});
    const minutesAt = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

    // Civil clock minutes: the shift is at most 24 hours, so it touches at most two dates.
    function getShiftConfig() {
      const dh = Math.max(1, Math.min(24, Number(document.getElementById('dayHours').value) || 12));
      const nh = Math.max(1, Math.min(24, Number(document.getElementById('nightShiftHours').value) || 12));
      const dayStart = minutesAt(validTime(document.getElementById('dayStartTime').value, '08:00'));
      const nightStart = minutesAt(validTime(document.getElementById('nightStartTime').value, '20:00'));
      function shift(hours, start, label, name, cls, color) {
        const end = start + Math.round(hours * 60);
        const overlap = (a, b) => Math.max(0, Math.min(end, b) - Math.max(start, a));
        const firstMin = overlap(0, DAY_MIN);
        const nextMin = overlap(DAY_MIN, 2 * DAY_MIN);
        const nightMin = overlap(0, 360) + overlap(1320, DAY_MIN + 360) + overlap(DAY_MIN + 1320, 2 * DAY_MIN);
        return {hours, firstMin, nextMin, night: nightMin / 60, label, name, cls, color, work: hours > 0};
      }
      return {
        day:   shift(dh, dayStart, `${dh}ч`, 'Дневная', 'shift-day', '#38BDF8'),
        day8:  shift(8, dayStart, '8ч', '5/2 (8ч)', 'shift-day', '#38BDF8'),
        night: shift(nh, nightStart, `${nh}ч Н`, 'Ночная', 'shift-night', '#A78BFA'),
        full:  shift(24, dayStart, '24ч', 'Сутки 24ч', 'shift-full', '#FBBF24'),
        off:   shift(0, 0, '', 'Выходной', '', '')
      };
    }

    const savedState = JSON.parse(localStorage.getItem('smena_web_state') || '{}');
    const urlParams = new URLSearchParams(window.location.search);
    const paramP = urlParams.get('p');
    const hasSharedUrl = Boolean(paramP && (PATTERNS[paramP] || paramP === 'custom'));

    document.getElementById('pattern').value = hasSharedUrl ? paramP : (savedState.pattern || '2-2-day');
    document.getElementById('startDate').value = urlParams.get('s') || savedState.startDate || todayISO;
    document.getElementById('dayHours').value = urlParams.get('dh') || (savedState.dayHours !== undefined ? savedState.dayHours : 12);
    document.getElementById('nightShiftHours').value = urlParams.get('nh') || (savedState.nightShiftHours !== undefined ? savedState.nightShiftHours : 12);
    document.getElementById('dayStartTime').value = validTime(urlParams.get('ds') || savedState.dayStartTime, '08:00');
    document.getElementById('nightStartTime').value = validTime(urlParams.get('ns') || savedState.nightStartTime, '20:00');

    const customParam = (urlParams.get('c') || '').split('-').map(Number);
    document.getElementById('cDay').value = customParam.length === 4 ? customParam[0] : (savedState.cDay !== undefined ? savedState.cDay : 2);
    document.getElementById('cNight').value = customParam.length === 4 ? customParam[1] : (savedState.cNight !== undefined ? savedState.cNight : 0);
    document.getElementById('cFull').value = customParam.length === 4 ? customParam[2] : (savedState.cFull !== undefined ? savedState.cFull : 0);
    document.getElementById('cOff').value = customParam.length === 4 ? customParam[3] : (savedState.cOff !== undefined ? savedState.cOff : 2);

    document.getElementById('payMode').value = savedState.payMode || 'hourly';
    document.getElementById('rate').value = savedState.rate !== undefined ? savedState.rate : 450;
    document.getElementById('nightBonus').value = savedState.nightBonus !== undefined ? savedState.nightBonus : 20;
    document.getElementById('bonus').value = savedState.bonus !== undefined ? savedState.bonus : 0;
    document.getElementById('penalty').value = savedState.penalty !== undefined ? savedState.penalty : 0;
    const defaultNorm = RU_NORM_HOURS[now.getFullYear()] ? RU_NORM_HOURS[now.getFullYear()][now.getMonth()] : 168;
    document.getElementById('autoNormToggle').checked = savedState.autoNormToggle !== undefined ? savedState.autoNormToggle : true;
    document.getElementById('normHours').value = savedState.normHours !== undefined ? savedState.normHours : defaultNorm;
    document.getElementById('overtimeToggle').checked = savedState.overtimeToggle !== undefined ? savedState.overtimeToggle : false;
    document.getElementById('autoHolidays').checked = savedState.autoHolidays !== undefined ? savedState.autoHolidays : true;
    document.getElementById('netToggle').checked = savedState.netToggle !== undefined ? savedState.netToggle : true;
    document.getElementById('partnerToggle').checked = Boolean(savedState.partnerToggle);
    document.getElementById('partnerPattern').value = savedState.partnerPattern || '5-2';
    document.getElementById('partnerStart').value = savedState.partnerStart || todayISO;

    let overrides = JSON.parse(localStorage.getItem('smena_web_overrides') || '{}');
    let holidayOverrides = JSON.parse(localStorage.getItem('smena_web_holidays') || '{}');

    function syncRateSliderUI() {
      const payMode = document.getElementById('payMode').value;
      const rateVal = Number(document.getElementById('rate').value) || 0;
      const wrap = document.getElementById('rateSliderWrap');
      const slider = document.getElementById('rateSlider');
      if (!wrap || !slider) return;
      if (payMode === 'hourly') {
        wrap.style.display = 'block';
        slider.min = 150;
        slider.max = 1500;
        slider.step = 10;
        slider.value = Math.max(150, Math.min(1500, rateVal));
      } else if (payMode === 'per_shift') {
        wrap.style.display = 'block';
        slider.min = 1500;
        slider.max = 15000;
        slider.step = 100;
        slider.value = Math.max(1500, Math.min(15000, rateVal));
      } else {
        wrap.style.display = 'block';
        slider.min = 25000;
        slider.max = 250000;
        slider.step = 1000;
        slider.value = Math.max(25000, Math.min(250000, rateVal));
      }
    }

    document.getElementById('rateSlider').addEventListener('input', (e) => {
      document.getElementById('rate').value = e.target.value;
      saveState();
      render();
    });

    function getCustomSequence() {
      const cd = Math.max(0, Math.min(15, Math.floor(Number(document.getElementById('cDay').value) || 0)));
      const cn = Math.max(0, Math.min(15, Math.floor(Number(document.getElementById('cNight').value) || 0)));
      const cf = Math.max(0, Math.min(15, Math.floor(Number(document.getElementById('cFull').value) || 0)));
      const co = Math.max(0, Math.min(15, Math.floor(Number(document.getElementById('cOff').value) || 0)));
      const seq = [
        ...Array(cd).fill('day'),
        ...Array(cn).fill('night'),
        ...Array(cf).fill('full'),
        ...Array(co).fill('off'),
      ];
      return seq.length ? seq : ['off'];
    }

    function saveState() {
      const state = {
        pattern: document.getElementById('pattern').value,
        startDate: document.getElementById('startDate').value,
        dayHours: Number(document.getElementById('dayHours').value) || 12,
        nightShiftHours: Number(document.getElementById('nightShiftHours').value) || 12,
        dayStartTime: validTime(document.getElementById('dayStartTime').value, '08:00'),
        nightStartTime: validTime(document.getElementById('nightStartTime').value, '20:00'),
        cDay: Number(document.getElementById('cDay').value) || 0,
        cNight: Number(document.getElementById('cNight').value) || 0,
        cFull: Number(document.getElementById('cFull').value) || 0,
        cOff: Number(document.getElementById('cOff').value) || 0,
        payMode: document.getElementById('payMode').value,
        rate: Number(document.getElementById('rate').value) || 0,
        nightBonus: Number(document.getElementById('nightBonus').value) || 0,
        bonus: Number(document.getElementById('bonus').value) || 0,
        penalty: Number(document.getElementById('penalty').value) || 0,
        autoNormToggle: document.getElementById('autoNormToggle').checked,
        normHours: Number(document.getElementById('normHours').value) || 168,
        overtimeToggle: document.getElementById('overtimeToggle').checked,
        autoHolidays: document.getElementById('autoHolidays').checked,
        netToggle: document.getElementById('netToggle').checked,
        partnerToggle: document.getElementById('partnerToggle').checked,
        partnerPattern: document.getElementById('partnerPattern').value,
        partnerStart: document.getElementById('partnerStart').value,
      };
      localStorage.setItem('smena_web_state', JSON.stringify(state));
    }

    function getMondayUTC(iso) {
      const [y, m, d] = iso.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dow = dt.getUTCDay();
      dt.setUTCDate(dt.getUTCDate() + (dow === 0 ? -6 : 1 - dow));
      return Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
    }

    function parseUTC(iso) {
      const [y, m, d] = iso.split('-').map(Number);
      return Date.UTC(y, m - 1, d);
    }

    function fmtMoney(n) {
      return Math.round(n).toLocaleString('ru-RU') + ' ₽';
    }

    function showToast(msg) {
      const t = document.getElementById('toast');
      document.getElementById('toastText').textContent = msg;
      t.classList.add('show');
      setTimeout(() => t.classList.remove('show'), 2400);
    }

    function createResolver() {
      const patKey = document.getElementById('pattern').value;
      const seq = patKey === 'custom' ? getCustomSequence() : (PATTERNS[patKey] || PATTERNS['2-2-day']);
      const startISO = document.getElementById('startDate').value || todayISO;
      const startMs = patKey === '5-2' ? getMondayUTC(startISO) : parseUTC(startISO);
      const SHIFTS = getShiftConfig();
      const autoHolidays = document.getElementById('autoHolidays').checked;

      return {
        patKey,
        seq,
        getShift(y, m, d) {
          const iso = toISO(y, m, d);
          let type;
          if (overrides[iso] && SHIFTS[overrides[iso]]) {
            type = overrides[iso];
          } else {
            type = getPatternShiftType(y, m, d, startMs, seq);
          }
          const sh = SHIFTS[type];
          // A manual mark always applies to this entire shift, as in previously saved schedules.
          const manual = holidayOverrides[iso];
          const marked = mmdd => manual !== undefined ? Boolean(manual) : autoHolidays && RU_HOLIDAYS.has(mmdd);
          const hFirst = sh.firstMin && marked(iso.slice(5)) ? sh.firstMin : 0;
          const hNext = sh.nextMin && marked(new Date(Date.UTC(y, m, d + 1)).toISOString().slice(5, 10)) ? sh.nextMin : 0;
          return { ...sh, type, hFirst, hNext, isHoliday: hFirst + hNext > 0, iso };
        }
      };
    }

    function createPartnerResolver() {
      const enabled = document.getElementById('partnerToggle').checked;
      const patKey = document.getElementById('partnerPattern').value;
      const seq = PATTERNS[patKey] || PATTERNS['5-2'];
      const startISO = document.getElementById('partnerStart').value || todayISO;
      const startMs = patKey === '5-2' ? getMondayUTC(startISO) : parseUTC(startISO);
      const SHIFTS = getShiftConfig();

      return {
        enabled,
        patKey,
        isWork(y, m, d) {
          if (!enabled) return true;
          const type = getPatternShiftType(y, m, d, startMs, seq);
          return Boolean(SHIFTS[type].work);
        }
      };
    }

    function updateTodayBanner(resolver) {
      const today = resolver.getShift(now.getFullYear(), now.getMonth(), now.getDate());
      const dot = document.getElementById('todayDot');
      const statusEl = document.getElementById('todayStatusText');
      const nextEl = document.getElementById('todayNextText');
      const dateStr = `${now.getDate()} ${MONTHS_GEN[now.getMonth()]}`;

      if (today.work) {
        dot.style.background = today.color;
        statusEl.innerHTML = `<strong>Сегодня, ${dateStr}</strong> · ${today.name} (${today.hours} ч${today.isHoliday ? ` · ×2: ${fmtHours(today.hFirst + today.hNext)} ч` : ''})`;
        let offIn = null;
        for (let step = 1; step <= 31; step++) {
          const nd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + step);
          if (!resolver.getShift(nd.getFullYear(), nd.getMonth(), nd.getDate()).work) {
            offIn = nd;
            break;
          }
        }
        nextEl.textContent = offIn ? `· Выходной ${offIn.getDate()} ${MONTHS_GEN[offIn.getMonth()]}` : '';
      } else {
        dot.style.background = '#34D399';
        statusEl.innerHTML = `<strong>Сегодня, ${dateStr}</strong> · Выходной`;
        let nextWork = null;
        for (let step = 1; step <= 31; step++) {
          const nd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + step);
          const s = resolver.getShift(nd.getFullYear(), nd.getMonth(), nd.getDate());
          if (s.work) {
            nextWork = { date: nd, shift: s };
            break;
          }
        }
        nextEl.textContent = nextWork
          ? `· Следующая смена ${nextWork.date.getDate()} ${MONTHS_GEN[nextWork.date.getMonth()]}`
          : '';
      }
    }

    function getCalcOptions() {
      return {
        payMode: document.getElementById('payMode').value,
        rate: Math.max(0, Number(document.getElementById('rate').value) || 0),
        nightPct: Math.max(0, Number(document.getElementById('nightBonus').value) || 0) / 100,
        bonus: Math.max(0, Number(document.getElementById('bonus').value) || 0),
        penalty: Math.max(0, Number(document.getElementById('penalty').value) || 0),
        autoNorm: document.getElementById('autoNormToggle').checked,
        normHours: Math.max(1, Number(document.getElementById('normHours').value) || 168),
        overtimeEnabled: document.getElementById('overtimeToggle').checked,
        isNet: document.getElementById('netToggle').checked,
      };
    }

    function computeMonthStats(y, m, resolver, opts) {
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      let workDaysTotal = 0;
      for (let d = 1; d <= daysInMonth; d++) {
        if (resolver.getShift(y, m, d).work) workDaysTotal++;
      }

      let totalHours = 0, nightHoursTotal = 0, holidayMinutes = 0;
      let baseRegular = 0, holidayExtraSum = 0, nightSum = 0, advGross = 0;

      for (let d = 1; d <= daysInMonth; d++) {
        const sh = resolver.getShift(y, m, d);
        if (!sh.work) continue;
        totalHours += sh.hours;
        nightHoursTotal += sh.night;

        let dayBase = 0, hourly = opts.rate;
        if (opts.payMode === 'hourly') {
          dayBase = sh.hours * opts.rate;
        } else if (opts.payMode === 'per_shift') {
          dayBase = opts.rate;
          hourly = sh.hours > 0 ? opts.rate / sh.hours : 0;
        } else {
          dayBase = workDaysTotal > 0 ? opts.rate / workDaysTotal : 0;
          hourly = sh.hours > 0 ? dayBase / sh.hours : 0;
        }

        const nBonus = sh.night * hourly * opts.nightPct;
        // Put each premium in the calendar period where those minutes actually fell.
        const hMonth = sh.hFirst + (d < daysInMonth ? sh.hNext : 0);
        const hAdvance = (d <= 15 ? sh.hFirst : 0) + (d < 15 ? sh.hNext : 0);
        holidayMinutes += hMonth;
        holidayExtraSum += hMonth / 60 * hourly;
        advGross += hAdvance / 60 * hourly;
        baseRegular += dayBase;
        nightSum += nBonus;
        if (d <= 15) advGross += dayBase + nBonus;
      }

      // Midnight on the 1st: the source shift may be in the preceding month or year.
      const prev = new Date(y, m, 0);
      const py = prev.getFullYear(), pm = prev.getMonth(), pd = prev.getDate();
      const lastShift = resolver.getShift(py, pm, pd);
      if (lastShift.hNext) {
        let hourly = opts.rate;
        if (opts.payMode === 'per_shift') hourly = opts.rate / lastShift.hours;
        if (opts.payMode === 'monthly_fixed') {
          let prevWorkDays = 0;
          for (let d = 1; d <= pd; d++) if (resolver.getShift(py, pm, d).work) prevWorkDays++;
          hourly = opts.rate / prevWorkDays / lastShift.hours;
        }
        const carry = lastShift.hNext / 60 * hourly;
        holidayMinutes += lastShift.hNext;
        holidayExtraSum += carry;
        advGross += carry;
      }

      const monthNorm = getMonthNorm(y, m, opts);
      const overtimeHours = Math.max(0, totalHours - monthNorm);
      const effectiveHourly = totalHours > 0 ? (baseRegular / totalHours) : 0;
      const overtimeExtra = (opts.overtimeEnabled && overtimeHours > 0)
        ? overtimeHours * effectiveHourly * 0.5
        : 0;

      const grossTotal = Math.max(0, baseRegular + holidayExtraSum + nightSum + overtimeExtra + opts.bonus - opts.penalty);
      const taxRate = opts.isNet ? 0.13 : 0;
      const taxAmount = grossTotal * taxRate;
      const netTotal = grossTotal - taxAmount;

      const netRounded = Math.round(netTotal);
      const advRounded = Math.min(netRounded, Math.round(advGross * (1 - taxRate)));
      const restRounded = Math.max(0, netRounded - advRounded);

      return {
        daysInMonth,
        monthNorm,
        workDaysTotal,
        totalHours,
        nightHoursTotal,
        holidayMinutes,
        overtimeHours,
        baseRegular,
        holidayExtraSum,
        nightSum,
        overtimeExtra,
        taxRate,
        taxAmount,
        netRounded,
        advRounded,
        restRounded,
      };
    }

    const MONTHS_SHORT = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];

    function renderForecast(resolver, opts) {
      const startBase = new Date(now.getFullYear(), now.getMonth(), 1);
      const viewStart = new Date(viewYear, viewMonth, 1);
      const diffMonths = (viewStart.getFullYear() - startBase.getFullYear()) * 12 + (viewStart.getMonth() - startBase.getMonth());
      const anchorOffset = (diffMonths >= 0 && diffMonths < 6) ? 0 : diffMonths;

      const items = [];
      for (let i = 0; i < 6; i++) {
        const dt = new Date(startBase.getFullYear(), startBase.getMonth() + anchorOffset + i, 1);
        const st = computeMonthStats(dt.getFullYear(), dt.getMonth(), resolver, opts);
        items.push({
          year: dt.getFullYear(),
          month: dt.getMonth(),
          total: st.netRounded,
          active: dt.getFullYear() === viewYear && dt.getMonth() === viewMonth,
        });
      }

      const maxVal = Math.max(1, ...items.map(x => x.total));
      const avgVal = items.reduce((a, b) => a + b.total, 0) / items.length;
      document.getElementById('forecastAvg').textContent = fmtMoney(avgVal);
      document.getElementById('forecastYear').textContent = fmtMoney(avgVal * 12);

      const barsEl = document.getElementById('forecastBars');
      const labelsEl = document.getElementById('forecastLabels');
      const avgBottomPx = Math.round((avgVal / maxVal) * 116) + 10;

      barsEl.innerHTML = `<div class="forecast-avg-line" style="bottom:${avgBottomPx}px"></div>` +
        items.map((it) => {
          const hPx = Math.max(14, Math.round((it.total / maxVal) * 116));
          const shortMoney = it.total >= 1000 ? `${Math.round(it.total / 1000)}к` : `${it.total}`;
          return `<button type="button" class="bar-col ${it.active ? 'active' : ''}" data-fy="${it.year}" data-fm="${it.month}" title="${MONTHS[it.month]} ${it.year}: ${fmtMoney(it.total)}">
            <span class="bar-val">${shortMoney}</span>
            <span class="bar-rect" style="height:${hPx}px"></span>
          </button>`;
        }).join('');

      labelsEl.innerHTML = items.map((it) =>
        `<span class="${it.active ? 'active' : ''}">${MONTHS_SHORT[it.month]}${it.year !== now.getFullYear() ? ' ’' + String(it.year).slice(-2) : ''}</span>`
      ).join('');
    }

    function renderCustomPreview(seq) {
      const box = document.getElementById('customCyclePreview');
      const labels = { day: 'Д', night: 'Н', full: '24', off: 'В' };
      box.innerHTML = seq.slice(0, 24).map(t =>
        `<span class="cycle-pill ${t}">${labels[t] || 'В'}</span>`
      ).join('') + (seq.length > 24 ? `<span class="cycle-pill">+${seq.length - 24}</span>` : '');
    }

    function render() {
      syncRateSliderUI();
      const resolver = createResolver();
      const partner = createPartnerResolver();
      document.getElementById('startDateWrap').style.display = resolver.patKey === '5-2' ? 'none' : 'block';
      document.getElementById('customCycleWrap').style.display = resolver.patKey === 'custom' ? 'block' : 'none';
      document.getElementById('partnerWrap').style.display = partner.enabled ? 'block' : 'none';
      document.getElementById('partnerStartWrap').style.display = partner.patKey === '5-2' ? 'none' : 'block';
      if (resolver.patKey === 'custom') renderCustomPreview(resolver.seq);
      document.getElementById('monthTitle').textContent = `${MONTHS[viewMonth]} ${viewYear}`;
      updateTodayBanner(resolver);

      const opts = getCalcOptions();
      const stats = computeMonthStats(viewYear, viewMonth, resolver, opts);
      if (opts.autoNorm && RU_NORM_HOURS[viewYear]) {
        document.getElementById('normHours').value = stats.monthNorm;
      }
      const firstDow = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;

      document.getElementById('salaryLabel').textContent = opts.isNet
        ? 'Прогноз на руки (после НДФЛ 13%)'
        : 'Прогноз до вычета налога';
      document.getElementById('totalSalary').textContent = fmtMoney(stats.netRounded);
      document.getElementById('advancePay').textContent = fmtMoney(stats.advRounded);
      document.getElementById('finalPay').textContent = fmtMoney(stats.restRounded);
      document.getElementById('nightPay').textContent = fmtMoney((stats.nightSum + stats.holidayExtraSum + stats.overtimeExtra) * (1 - stats.taxRate));
      const avgPerShift = stats.workDaysTotal > 0 ? stats.netRounded / stats.workDaysTotal : 0;
      document.getElementById('avgShiftPay').textContent = fmtMoney(avgPerShift);
      document.getElementById('shiftsSummary').textContent = `${stats.workDaysTotal} смен · ${stats.totalHours} ч`;

      const pct = Math.min(100, Math.round((stats.totalHours / stats.monthNorm) * 100));
      const realPct = Math.round((stats.totalHours / stats.monthNorm) * 100);
      const overtime = stats.totalHours - stats.monthNorm;
      document.getElementById('normLabel').textContent = `Выработка: ${stats.totalHours} / ${stats.monthNorm} ч`;
      document.getElementById('overtimeLabel').textContent = overtime > 0
        ? `${realPct}% (+${overtime} ч)`
        : `${realPct}%`;
      document.getElementById('progressFill').style.width = `${pct}%`;

      document.getElementById('breakdownRows').innerHTML = [
        `<div class="breakdown-row"><span>База (${stats.workDaysTotal} смен / ${stats.totalHours} ч)</span><strong>${fmtMoney(stats.baseRegular)}</strong></div>`,
        `<div class="breakdown-row"><span>Ночные (${fmtHours(stats.nightHoursTotal * 60)} ч · +${Math.round(opts.nightPct*100)}%)</span><strong>+${fmtMoney(stats.nightSum)}</strong></div>`,
        `<div class="breakdown-row"><span>Праздничные ×2 (${fmtHours(stats.holidayMinutes)} ч)</span><strong>+${fmtMoney(stats.holidayExtraSum)}</strong></div>`,
        stats.overtimeExtra > 0 ? `<div class="breakdown-row"><span>Переработка (${stats.overtimeHours} ч · ×1.5)</span><strong>+${fmtMoney(stats.overtimeExtra)}</strong></div>` : '',
        opts.bonus > 0 ? `<div class="breakdown-row"><span>Премия</span><strong>+${fmtMoney(opts.bonus)}</strong></div>` : '',
        opts.penalty > 0 ? `<div class="breakdown-row"><span>Вычет</span><strong style="color:var(--negative)">−${fmtMoney(opts.penalty)}</strong></div>` : '',
        opts.isNet ? `<div class="breakdown-row"><span>НДФЛ 13%</span><strong style="color:var(--negative)">−${fmtMoney(stats.taxAmount)}</strong></div>` : '',
        `<div class="breakdown-row" style="border-top:1px solid var(--hairline); padding-top:8px; margin-top:4px;"><span>Итого ${opts.isNet ? 'на руки' : '(Gross)'}</span><strong style="color:var(--positive)">${fmtMoney(stats.netRounded)}</strong></div>`
      ].join('');

      lastReportText = [
        `Сменщик — ${MONTHS[viewMonth]} ${viewYear}`,
        `Смен: ${stats.workDaysTotal} · Часов: ${stats.totalHours} (ночных: ${fmtHours(stats.nightHoursTotal * 60)} ч, праздничных ×2: ${fmtHours(stats.holidayMinutes)} ч)`,
        `Аванс (1–15): ${fmtMoney(stats.advRounded)}`,
        `Зарплата (16–31): ${fmtMoney(stats.restRounded)}`,
        `Доплаты (ночные, ×2, перераб.): ${fmtMoney((stats.nightSum + stats.holidayExtraSum + stats.overtimeExtra) * (1 - stats.taxRate))}`,
        `Итого ${opts.isNet ? 'на руки' : '(Gross)'}: ${fmtMoney(stats.netRounded)}`
      ].join('\n');

      renderForecast(resolver, opts);

      const grid = document.getElementById('daysGrid');
      grid.innerHTML = '';
      const totalCells = Math.ceil((firstDow + stats.daysInMonth) / 7) * 7;
      let sharedOffCount = 0;

      for (let i = 0; i < totalCells; i++) {
        const dt = new Date(viewYear, viewMonth, 1 - firstDow + i);
        const y = dt.getFullYear(), m = dt.getMonth(), d = dt.getDate();
        const isCurr = m === viewMonth;
        const sh = resolver.getShift(y, m, d);
        const hasCustomOverride = Boolean(overrides[sh.iso] || holidayOverrides[sh.iso] !== undefined);
        const partnerOff = partner.enabled && !partner.isWork(y, m, d);
        const isBothOff = partnerOff && !sh.work;
        if (isCurr && isBothOff) sharedOffCount++;

        const el = document.createElement('button'); el.type = 'button'; el.dataset.iso = sh.iso; el.setAttribute('aria-label', d+' '+MONTHS_GEN[m]+' '+y+', '+sh.name+(sh.work?' '+sh.hours+' ч':'')+(sh.isHoliday?', часы по двойному тарифу':''));
        el.className = `day-cell ${sh.cls} ${!isCurr ? 'muted' : ''} ${sh.iso === todayISO ? 'today' : ''} ${hasCustomOverride ? 'has-override' : ''} ${isBothOff ? 'both-off' : ''}`;
        el.innerHTML =
          (sh.isHoliday ? `<span class="holiday-tag" title="По двойному тарифу: ${fmtHours(sh.hFirst + sh.hNext)} ч">×2</span>` : (isBothOff ? `<span class="shared-tag">Общ</span>` : '')) +
          `<span class="day-num">${d}</span>` +
          (sh.work ? `<span class="day-meta">${sh.label}</span>` : '');

        el.onclick = () => {
          if (activeBrush === 'auto') {
            delete overrides[sh.iso];
            delete holidayOverrides[sh.iso];
          } else if (activeBrush === 'holiday') {
            if (!sh.work) {
              showToast('Отметка ×2 ставится на рабочую смену');
              return;
            }
            holidayOverrides[sh.iso] = !sh.isHoliday;
          } else if (activeBrush === 'cycle') {
            const current = overrides[sh.iso] ?? null;
            const curIdx = OVERRIDE_CYCLE.indexOf(current);
            const next = OVERRIDE_CYCLE[(curIdx + 1) % OVERRIDE_CYCLE.length];
            if (next === null) delete overrides[sh.iso];
            else overrides[sh.iso] = next;
          } else {
            overrides[sh.iso] = activeBrush;
          }
          localStorage.setItem('smena_web_overrides', JSON.stringify(overrides));
          localStorage.setItem('smena_web_holidays', JSON.stringify(holidayOverrides));
          render();
        };

        grid.appendChild(el);
      }

      const sharedLegend = document.getElementById('sharedLegendItem');
      sharedLegend.style.display = partner.enabled ? '' : 'none';
      document.getElementById('sharedCountText').textContent = `Общие выходные: ${sharedOffCount}`;
      if (typeof window.refreshShiftUI==='function') window.refreshShiftUI(resolver,opts,stats);
    }

    // Быстрые чипы часов и ставки
    document.addEventListener('click', (e) => {
      const chip = e.target.closest('.quick-chip');
      if (!chip) return;
      const input = document.getElementById(chip.dataset.fillTarget);
      if (!input) return;
      input.value = chip.dataset.fillVal;
      saveState();
      render();
    });

    // Клик по столбцам 6-месячного прогноза
    document.getElementById('forecastBars').addEventListener('click', (e) => {
      const bar = e.target.closest('.bar-col');
      if (!bar) return;
      viewYear = Number(bar.dataset.fy);
      viewMonth = Number(bar.dataset.fm);
      if(window.shiftFullMonth) window.shiftFullMonth();
      render(); location.hash='calculator';
    });

    // Горячие клавиши: стрелки влево/вправо меняют месяц
    document.addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]') || document.body.dataset.pane !== 'calculator' || ['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)) return;
      if (document.body.dataset.view === 'week' && (e.key === 'ArrowLeft'|| e.key === 'ArrowRight')) { window.shiftWeek(e.key === 'ArrowLeft'?-1:1); return; }
      if (e.key === 'ArrowLeft') { viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; } render(); }
      if (e.key === 'ArrowRight') { viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; } render(); }
    });

    document.getElementById('brushBar').addEventListener('click', (e) => {
      const btn = e.target.closest('.brush-chip');
      if (!btn) return;
      activeBrush = btn.dataset.brush;
      document.querySelectorAll('.brush-chip').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });

    document.querySelectorAll('.preset-card').forEach(card => {
      card.addEventListener('click', () => {
        document.getElementById('pattern').value = card.dataset.preset;
        document.getElementById('dayHours').value = card.dataset.dh;
        saveState();
        render();
        location.hash='calculator';
        showToast('График применён');
      });
    });

    document.getElementById('normHours').addEventListener('input', () => {
      document.getElementById('autoNormToggle').checked = false;
    });

    ['pattern','startDate','dayHours','nightShiftHours','dayStartTime','nightStartTime','cDay','cNight','cFull','cOff','payMode','rate','nightBonus','bonus','penalty','autoNormToggle','normHours','overtimeToggle','autoHolidays','netToggle','partnerToggle','partnerPattern','partnerStart'].forEach(id => {
      document.getElementById(id).addEventListener('input', () => { saveState(); render(); });
      document.getElementById(id).addEventListener('change', () => { saveState(); render(); });
    });

    document.getElementById('prevMonth').onclick = () => { viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; } render(); };
    document.getElementById('nextMonth').onclick = () => { viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; } render(); };
    document.getElementById('todayBtn').onclick = () => { viewYear = now.getFullYear(); viewMonth = now.getMonth(); render(); };

    document.getElementById('resetOverridesBtn').onclick = () => {
      if (confirm('Сбросить все ручные правки дней и праздничных смен?')) {
        overrides = {};
        holidayOverrides = {};
        localStorage.removeItem('smena_web_overrides');
        localStorage.removeItem('smena_web_holidays');
        render();
      }
    };

    document.getElementById('copyReportBtn').onclick = async () => {
      try {
        await navigator.clipboard.writeText(lastReportText);
        showToast('Табель скопирован в буфер обмена');
      } catch {
        alert(lastReportText);
      }
    };

    document.getElementById('shareLinkBtn').onclick = async () => {
      const pat = document.getElementById('pattern').value;
      const params = new URLSearchParams({
        p: pat,
        s: document.getElementById('startDate').value,
        dh: document.getElementById('dayHours').value,
        nh: document.getElementById('nightShiftHours').value,
        ds: validTime(document.getElementById('dayStartTime').value, '08:00'),
        ns: validTime(document.getElementById('nightStartTime').value, '20:00')
      });
      if (pat === 'custom') {
        params.set('c', [
          document.getElementById('cDay').value || 0,
          document.getElementById('cNight').value || 0,
          document.getElementById('cFull').value || 0,
          document.getElementById('cOff').value || 0
        ].join('-'));
      }
      const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
      try {
        await navigator.clipboard.writeText(url);
        showToast('Ссылка на график скопирована');
      } catch {
        prompt('Скопируйте ссылку на ваш график:', url);
      }
    };

    document.getElementById('downloadIcsBtn').onclick = () => {
      const resolver = createResolver();
      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Smenshik//Shift Calendar//RU',
        'CALSCALE:GREGORIAN'
      ];
      for (let offset = 0; offset < 3; offset++) {
        const dt = new Date(viewYear, viewMonth + offset, 1);
        const y = dt.getFullYear(), m = dt.getMonth();
        const dim = new Date(y, m + 1, 0).getDate();
        for (let d = 1; d <= dim; d++) {
          const sh = resolver.getShift(y, m, d);
          if (!sh.work) continue;
          const startStr = `${y}${String(m+1).padStart(2,'0')}${String(d).padStart(2,'0')}`;
          const nextDt = new Date(y, m, d + 1);
          const endStr = `${nextDt.getFullYear()}${String(nextDt.getMonth()+1).padStart(2,'0')}${String(nextDt.getDate()).padStart(2,'0')}`;
          lines.push(
            'BEGIN:VEVENT',
            `UID:${sh.iso}-${sh.type}@smenshik`,
            `DTSTART;VALUE=DATE:${startStr}`,
            `DTEND;VALUE=DATE:${endStr}`,
            `SUMMARY:Смена: ${sh.name} (${sh.hours}ч${sh.isHoliday ? ` · ×2: ${fmtHours(sh.hFirst + sh.hNext).replace(',', '.')}ч` : ''})`,
            'END:VEVENT'
          );
        }
      }
      lines.push('END:VCALENDAR');
      const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `smena-${viewYear}-${String(viewMonth+1).padStart(2,'0')}.ics`;
      a.click();
      URL.revokeObjectURL(a.href);
      showToast('Файл .ics сохранён (на 3 месяца)');
    };

    document.getElementById('printBtn').onclick = () => window.print();

    if (hasSharedUrl) {
      showToast('Открыт график смен по ссылке');
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    render();
