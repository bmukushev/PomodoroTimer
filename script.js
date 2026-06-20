// ─── Timer state ───────────────────────────────────────────

let workTime  = 25 * 60;
let breakTime = 5 * 60;
let timeLeft  = workTime;

let timer        = null;
let isPaused     = false;
let isBreak      = false;
let timerRunning = false;

const timerDisplay  = document.getElementById("timer");
const usernameInput = document.getElementById("userName");
const taskInput     = document.getElementById("taskName");
const modeLabel     = document.getElementById("modeLabel");
const statusEl      = document.getElementById("status");

loadStatistics();
updateTimer();
updateProgress();

// ─── Helpers ───────────────────────────────────────────────

function getBreakTime() {
    return parseInt(document.querySelector('input[name="break"]:checked').value) * 60;
}

function updateTimer() {
    const m = Math.floor(timeLeft / 60);
    const s = timeLeft % 60;
    timerDisplay.textContent = String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

function updateProgress() {
    const total = isBreak ? breakTime : workTime;
    const pct   = total > 0 ? ((total - timeLeft) / total) * 100 : 0;
    const bar   = document.getElementById("progressBar");
    bar.style.width = Math.min(100, Math.max(0, pct)).toFixed(2) + "%";
    bar.className   = "progress-bar" + (isBreak ? " break-mode" : "");
}

// ─── Timer ─────────────────────────────────────────────────

function startTimer() {
    clearInterval(timer);
    breakTime    = getBreakTime();
    timeLeft     = workTime;
    isBreak      = false;
    isPaused     = false;
    timerRunning = true;

    modeLabel.textContent = "Работа";
    statusEl.textContent  = "Таймер запущен";
    updateTimer();
    updateProgress();

    timer = setInterval(runTimer, 1000);

    // Start metronome if enabled
    if (document.getElementById("metroEnabled").checked) {
        window.metro && window.metro.start();
    }
}

function runTimer() {
    if (isPaused) return;

    if (timeLeft > 0) {
        timeLeft--;
        updateTimer();
        updateProgress();
    } else {
        if (!isBreak) {
            savePomodoro();
            isBreak  = true;
            timeLeft = breakTime;
            modeLabel.textContent = "Перерыв";
            statusEl.textContent  = "Помидор завершён! Время отдыха.";
            alert("Помидор завершён! Время отдыха.");
        } else {
            isBreak  = false;
            timeLeft = workTime;
            modeLabel.textContent = "Работа";
            statusEl.textContent  = "Перерыв завершён. Начинаем следующий помидор.";
            alert("Перерыв завершён. Начинаем следующий помидор.");
        }
        updateTimer();
        updateProgress();
    }
}

function pauseTimer() {
    isPaused = true;
    statusEl.textContent = "Пауза";
}

function resumeTimer() {
    isPaused = false;
    statusEl.textContent = "Таймер запущен";
}

function stopTimer() {
    clearInterval(timer);
    timer        = null;
    isPaused     = false;
    isBreak      = false;
    timeLeft     = workTime;
    timerRunning = false;

    modeLabel.textContent = "Работа";
    statusEl.textContent  = "Введите имя, задание и нажмите «Старт»";
    updateTimer();
    updateProgress();

    window.metro && window.metro.stop();
}

// ─── Save ──────────────────────────────────────────────────

function savePomodoro() {
    const now   = new Date();
    const entry = {
        user:      usernameInput.value.trim() || "Аноним",
        task:      taskInput.value.trim()     || "Без задачи",
        date:      now.toLocaleDateString("ru-RU"),
        time:      now.toLocaleTimeString("ru-RU"),
        timestamp: now.getTime()
    };
    const history = getHistory();
    history.unshift(entry);
    localStorage.setItem("history", JSON.stringify(history));
    renderStats();
}

// ─── Data helpers ──────────────────────────────────────────

function getHistory() {
    return JSON.parse(localStorage.getItem("history")) || [];
}

function todayStr() {
    return new Date().toLocaleDateString("ru-RU");
}

function entryTs(entry) {
    if (entry.timestamp) return entry.timestamp;
    const p = entry.date ? entry.date.split(".") : [];
    if (p.length === 3) return new Date(+p[2], +p[1] - 1, +p[0]).getTime();
    return 0;
}

function getWeekStart() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    const day = d.getDay();
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
    return d.getTime();
}

function getMonthStart() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

function timeOfDay(entry) {
    const h = parseInt((entry.time || "0").split(":")[0]);
    if (h >= 6  && h < 12) return "Утро";
    if (h >= 12 && h < 18) return "День";
    if (h >= 18 && h < 24) return "Вечер";
    return "Ночь";
}

function dayOfWeek(entry) {
    const ts = entryTs(entry);
    return ts ? new Date(ts).getDay() : -1;
}

function calcStreak(history) {
    const dates = [...new Set(history.map(e => e.date))];
    if (!dates.length) return 0;
    const parsed = dates.map(d => {
        const p = d.split(".");
        return p.length === 3
            ? new Date(+p[2], +p[1] - 1, +p[0]).getTime()
            : new Date(d).getTime();
    }).sort((a, b) => b - a);
    const DAY   = 86400000;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let streak  = 0;
    let current = today.getTime();
    for (const ts of parsed) {
        if (ts === current) { streak++; current -= DAY; }
        else if (ts < current) break;
    }
    return streak;
}

function bestDay(history) {
    const cnt = {};
    history.forEach(e => { cnt[e.date] = (cnt[e.date] || 0) + 1; });
    let max = 0, date = "—";
    Object.entries(cnt).forEach(([d, n]) => { if (n > max) { max = n; date = d; } });
    return { date, count: max };
}

// ─── Render stats ──────────────────────────────────────────

function renderStats() {
    const history    = getHistory();
    const today      = todayStr();
    const weekStart  = getWeekStart();
    const monthStart = getMonthStart();

    document.getElementById("todayPomodoros").textContent =
        history.filter(e => e.date === today).length;
    document.getElementById("weekPomodoros").textContent =
        history.filter(e => entryTs(e) >= weekStart).length;
    document.getElementById("monthPomodoros").textContent =
        history.filter(e => entryTs(e) >= monthStart).length;
    document.getElementById("totalPomodoros").textContent = history.length;

    document.getElementById("streakDays").textContent = calcStreak(history);

    const bd = bestDay(history);
    document.getElementById("bestDayVal").textContent =
        bd.count > 0 ? `${bd.date} (${bd.count})` : "—";

    const ago30  = Date.now() - 30 * 86400000;
    const last30 = history.filter(e => entryTs(e) >= ago30);
    const days30 = new Set(last30.map(e => e.date)).size;
    document.getElementById("avgPerDay").textContent =
        days30 > 0 ? (last30.length / days30).toFixed(1) : "0";

    renderTodChart(history);
    renderDowChart(history);
    renderTopTasks(history);
    renderByUser(history);
    renderHistory(history);
}

function renderTodChart(history) {
    const slots  = { "Утро": 0, "День": 0, "Вечер": 0, "Ночь": 0 };
    const icons  = { "Утро": "🌅", "День": "☀️", "Вечер": "🌆", "Ночь": "🌙" };
    const colors = {
        "Утро":  "linear-gradient(90deg,#f59f00,#ffd43b)",
        "День":  "linear-gradient(90deg,#d9480f,#ff922b)",
        "Вечер": "linear-gradient(90deg,#7048e8,#9775fa)",
        "Ночь":  "linear-gradient(90deg,#1864ab,#4dabf7)"
    };
    history.forEach(e => { slots[timeOfDay(e)]++; });
    const max = Math.max(...Object.values(slots), 1);
    document.getElementById("todChart").innerHTML =
        Object.entries(slots).map(([label, count]) => `
            <div class="tod-row">
                <div class="tod-label">${icons[label]} ${label}</div>
                <div class="tod-bar-wrap">
                    <div class="tod-bar" style="width:${(count/max*100).toFixed(1)}%;background:${colors[label]}"></div>
                </div>
                <div class="tod-count">${count}</div>
            </div>`).join("");
}

function renderDowChart(history) {
    const labels = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
    const counts = [0,0,0,0,0,0,0];
    history.forEach(e => {
        const d = dayOfWeek(e);
        if (d === -1) return;
        counts[d === 0 ? 6 : d - 1]++;
    });
    const max = Math.max(...counts, 1);
    document.getElementById("dowChartWrap").innerHTML =
        `<div class="dow-chart">` +
        labels.map((day, i) => `
            <div class="dow-col">
                <div class="dow-count">${counts[i] || ""}</div>
                <div class="dow-bar-wrap">
                    <div class="dow-bar" style="height:${(counts[i]/max*100).toFixed(1)}%"></div>
                </div>
                <div class="dow-label">${day}</div>
            </div>`).join("") +
        `</div>`;
}

function renderTopTasks(history) {
    const cnt    = {};
    history.forEach(e => { cnt[e.task] = (cnt[e.task] || 0) + 1; });
    const sorted = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const max    = sorted.length ? sorted[0][1] : 1;
    const el     = document.getElementById("topTasks");
    if (!sorted.length) { el.innerHTML = '<p class="empty-msg">Пока нет данных</p>'; return; }
    el.innerHTML = sorted.map(([task, count], i) => `
        <div class="rank-row">
            <div class="rank-num">#${i + 1}</div>
            <div class="rank-info">
                <div class="rank-name">${escHtml(task)}</div>
                <div class="rank-bar-wrap"><div class="rank-bar" style="width:${(count/max*100).toFixed(1)}%"></div></div>
            </div>
            <div class="rank-val">${count} 🍅</div>
        </div>`).join("");
}

function renderByUser(history) {
    const cnt    = {};
    history.forEach(e => { cnt[e.user] = (cnt[e.user] || 0) + 1; });
    const sorted = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
    const max    = sorted.length ? sorted[0][1] : 1;
    const el     = document.getElementById("byUser");
    if (!sorted.length) { el.innerHTML = '<p class="empty-msg">Пока нет данных</p>'; return; }
    el.innerHTML = sorted.map(([user, count]) => `
        <div class="rank-row">
            <div class="user-avatar">${escHtml(user[0].toUpperCase())}</div>
            <div class="rank-info">
                <div class="rank-name">${escHtml(user)}</div>
                <div class="rank-bar-wrap"><div class="rank-bar user-bar" style="width:${(count/max*100).toFixed(1)}%"></div></div>
            </div>
            <div class="rank-val">${count} 🍅</div>
        </div>`).join("");
}

function renderHistory(history) {
    const el = document.getElementById("taskList");
    if (!history.length) { el.innerHTML = '<li class="empty-msg">История пуста</li>'; return; }
    el.innerHTML = history.slice(0, 20).map(item => `
        <li>
            <strong>${escHtml(item.user)}</strong> — ${escHtml(item.task)}
            <span class="task-date">${item.date}, ${item.time}</span>
        </li>`).join("");
}

function escHtml(str) {
    return String(str).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

function loadStatistics() { renderStats(); }

// ─── Timer event listeners ─────────────────────────────────

document.getElementById("startBtn").addEventListener("click", startTimer);
document.getElementById("pauseBtn").addEventListener("click", pauseTimer);
document.getElementById("continueBtn").addEventListener("click", resumeTimer);
document.getElementById("stopBtn").addEventListener("click", stopTimer);
document.getElementById("clearStatsBtn").addEventListener("click", () => {
    if (confirm("Очистить всю статистику?")) {
        localStorage.removeItem("history");
        renderStats();
    }
});

// Toggle metronome while timer is running
document.getElementById("metroEnabled").addEventListener("change", e => {
    if (!timerRunning) return;
    if (e.target.checked) window.metro && window.metro.start();
    else                  window.metro && window.metro.stop();
});

// ─── Metronome ─────────────────────────────────────────────

(function () {

    // ── Canvas constants ─────────────────────────────────────
    const CW = 280, CH = 300;
    const CX = CW / 2, PY = 152;       // canvas centre X, pivot Y
    const NEEDLE_UP   = -(PY - 12);    // tip above pivot (y=12)
    const NEEDLE_DOWN =  CH - PY - 12; // tail below pivot (y=288)
    const WEIGHT_REL  = -92;           // weight centre relative to pivot
    const MAX_ANGLE   = 0.42;          // radians ≈ 24°
    const BT_Y = PY - 10, BB_Y = CH - 12; // body top/bottom Y
    const BT_HW = 42, BB_HW = 96;         // body half-widths

    const TEMPO_NAMES = [
        [200,"Prestissimo"],[176,"Presto"],[156,"Vivace"],
        [120,"Allegro"],   [108,"Moderato"],[76,"Andante"],
        [66,"Larghetto"],  [60,"Largo"],   [0,"Grave"],
    ];

    // ── State ────────────────────────────────────────────────
    let running   = false;
    let muted     = false;
    let bpm       = 80;
    let animId    = null;
    let t0        = null;
    let beatTo    = null;
    let beatCount = 0;
    let beatFlash = -9999;
    let acObj     = null;

    // ── Canvas setup (HiDPI) ────────────────────────────────
    const canvas = document.getElementById("metroCanvas");
    const dpr    = window.devicePixelRatio || 1;
    canvas.width  = CW * dpr;
    canvas.height = CH * dpr;
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);

    // ── Audio context ────────────────────────────────────────
    function getAC() {
        if (!acObj) acObj = new (window.AudioContext || window.webkitAudioContext)();
        return acObj;
    }

    // ── Sound: Electronic ────────────────────────────────────
    function sndElectronic(accent) {
        const ac = getAC(), now = ac.currentTime;
        const osc = ac.createOscillator(), g = ac.createGain();
        osc.type = "sine";
        osc.frequency.value = accent ? 1400 : 880;
        g.gain.setValueAtTime(accent ? 0.85 : 0.5, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(g); g.connect(ac.destination);
        osc.start(now); osc.stop(now + 0.09);

        const sz = Math.ceil(ac.sampleRate * 0.013);
        const buf = ac.createBuffer(1, sz, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < sz; i++) d[i] = (Math.random()*2-1) * Math.pow(1-i/sz, 2);
        const ns = ac.createBufferSource(), ng = ac.createGain();
        ns.buffer = buf; ng.gain.value = accent ? 0.4 : 0.22;
        ns.connect(ng); ng.connect(ac.destination); ns.start(now);
    }

    // ── Sound: Mechanical clock ──────────────────────────────
    // Sharp high "tick" + low resonant "tock" — like a wall clock
    function sndMechanical(accent) {
        const ac = getAC(), now = ac.currentTime;

        // "Tick": filtered noise burst, 3–5 kHz
        const sz = Math.ceil(ac.sampleRate * 0.006);
        const buf = ac.createBuffer(1, sz, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < sz; i++) d[i] = (Math.random()*2-1) * (1 - i/sz);
        const ns = ac.createBufferSource();
        const bf = ac.createBiquadFilter();
        bf.type = "bandpass"; bf.frequency.value = 4500; bf.Q.value = 0.6;
        const ng = ac.createGain();
        ng.gain.setValueAtTime(accent ? 1.8 : 1.1, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
        ns.buffer = buf; ns.connect(bf); bf.connect(ng); ng.connect(ac.destination); ns.start(now);

        // "Tock": low sine, quick decay — body resonance
        const osc = ac.createOscillator(), og = ac.createGain();
        osc.type = "sine"; osc.frequency.value = accent ? 195 : 158;
        og.gain.setValueAtTime(accent ? 0.5 : 0.3, now);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(og); og.connect(ac.destination);
        osc.start(now); osc.stop(now + 0.19);

        // Small click body at ~1200 Hz for extra "tick" character
        const osc2 = ac.createOscillator(), og2 = ac.createGain();
        osc2.type = "sine"; osc2.frequency.value = 1200;
        og2.gain.setValueAtTime(accent ? 0.2 : 0.12, now);
        og2.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
        osc2.connect(og2); og2.connect(ac.destination);
        osc2.start(now); osc2.stop(now + 0.03);
    }

    // ── Sound: Wood block ────────────────────────────────────
    // Band-pass filtered noise — hollow, percussive
    function sndWood(accent) {
        const ac = getAC(), now = ac.currentTime;
        const sz = Math.ceil(ac.sampleRate * 0.03);
        const buf = ac.createBuffer(1, sz, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < sz; i++) d[i] = (Math.random()*2-1) * Math.pow(1-i/sz, 2.5);

        // Primary resonance
        const ns1 = ac.createBufferSource();
        const bf1 = ac.createBiquadFilter();
        bf1.type = "bandpass"; bf1.frequency.value = accent ? 680 : 520; bf1.Q.value = 12;
        const ng1 = ac.createGain();
        ng1.gain.setValueAtTime(accent ? 2.2 : 1.4, now);
        ng1.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        ns1.buffer = buf; ns1.connect(bf1); bf1.connect(ng1); ng1.connect(ac.destination); ns1.start(now);

        // Attack transient (higher)
        const ns2 = ac.createBufferSource();
        const bf2 = ac.createBiquadFilter();
        bf2.type = "bandpass"; bf2.frequency.value = accent ? 2200 : 1800; bf2.Q.value = 4;
        const ng2 = ac.createGain();
        ng2.gain.setValueAtTime(accent ? 0.7 : 0.4, now);
        ng2.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
        ns2.buffer = buf; ns2.connect(bf2); bf2.connect(ng2); ng2.connect(ac.destination); ns2.start(now);
    }

    // ── Sound: Bell ──────────────────────────────────────────
    // Multiple sine partials with slow exponential decay
    function sndBell(accent) {
        const ac  = getAC(), now = ac.currentTime;
        const f0  = accent ? 1320 : 990;
        const dur = accent ? 0.7  : 0.45;
        // Chowning bell partial ratios & amplitudes
        [[1, 1.0], [2.756, 0.45], [5.404, 0.22], [8.933, 0.11], [13.34, 0.05]]
        .forEach(([ratio, amp]) => {
            const osc = ac.createOscillator(), g = ac.createGain();
            osc.type = "sine"; osc.frequency.value = f0 * ratio;
            const vol = (accent ? 0.6 : 0.38) * amp;
            g.gain.setValueAtTime(vol, now);
            // Each partial decays at a slightly different rate
            g.gain.exponentialRampToValueAtTime(0.001, now + dur / (1 + ratio * 0.03));
            osc.connect(g); g.connect(ac.destination);
            osc.start(now); osc.stop(now + dur + 0.1);
        });
        // Add subtle noise attack for physicality
        const sz = Math.ceil(ac.sampleRate * 0.005);
        const buf = ac.createBuffer(1, sz, ac.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < sz; i++) data[i] = (Math.random()*2-1)*(1-i/sz);
        const ns = ac.createBufferSource(), ng = ac.createGain();
        ns.buffer = buf; ng.gain.value = accent ? 0.15 : 0.08;
        ns.connect(ng); ng.connect(ac.destination); ns.start(now);
    }

    // ── Dispatch sound ───────────────────────────────────────
    function playClick(accent) {
        if (muted) return;
        const type = (document.querySelector('input[name="soundType"]:checked') || {}).value || "electronic";
        try {
            if      (type === "mechanical") sndMechanical(accent);
            else if (type === "wood")       sndWood(accent);
            else if (type === "bell")       sndBell(accent);
            else                            sndElectronic(accent);
        } catch (_) {}
    }

    // ── Beat scheduling ──────────────────────────────────────
    function scheduleBeat() {
        if (!running) return;
        beatFlash = performance.now();
        playClick(beatCount % 2 === 0);
        beatCount++;
        beatTo = setTimeout(scheduleBeat, 60000 / bpm);
    }

    // ── Start / stop ─────────────────────────────────────────
    function start() {
        if (running) return;
        running   = true;
        t0        = performance.now();
        beatCount = 0;
        scheduleBeat();
        animId = requestAnimationFrame(frame);
    }

    function stop() {
        running = false;
        clearTimeout(beatTo);
        cancelAnimationFrame(animId);
        animId = null;
        draw(0, 0);
    }

    // ── Animation ────────────────────────────────────────────
    function frame(ts) {
        if (!running) return;
        const elapsed = ts - t0;
        const beatMs  = 60000 / bpm;
        const phase   = (elapsed % (beatMs * 2)) / (beatMs * 2);
        const angle   = MAX_ANGLE * Math.cos(2 * Math.PI * phase);
        const flash   = Math.max(0, 1 - (performance.now() - beatFlash) / 140);
        draw(angle, flash);
        animId = requestAnimationFrame(frame);
    }

    // ── BPM ──────────────────────────────────────────────────
    function setBpm(val) {
        bpm = Math.max(40, Math.min(208, val | 0));
        document.getElementById("bpmSlider").value = bpm;
        document.getElementById("bpmInput").value  = bpm;

        // Slider fill gradient
        const pct = ((bpm - 40) / 168 * 100).toFixed(1);
        document.getElementById("bpmSlider").style.background =
            `linear-gradient(90deg,#d9480f ${pct}%,#dee2e6 ${pct}%)`;

        // Tempo name
        const t = TEMPO_NAMES.find(([min]) => bpm >= min);
        document.getElementById("tempoLabel").textContent = t ? t[1] : "Grave";

        if (running) {
            clearTimeout(beatTo);
            t0 = performance.now();
            beatCount = 0;
            scheduleBeat();
        }
    }

    // ── Canvas draw ──────────────────────────────────────────
    function draw(angle, flash) {
        c.clearRect(0, 0, CW, CH);

        // Body path helper
        function bodyPath() {
            c.beginPath();
            c.moveTo(CX - BB_HW, BB_Y); c.lineTo(CX + BB_HW, BB_Y);
            c.lineTo(CX + BT_HW, BT_Y); c.lineTo(CX - BT_HW, BT_Y);
            c.closePath();
        }

        // Drop shadow
        c.save();
        c.shadowColor = "rgba(0,0,0,0.28)"; c.shadowBlur = 24; c.shadowOffsetY = 9;
        bodyPath(); c.fillStyle = "#1a1a1a"; c.fill();
        c.restore();

        // Wood-grain gradient
        const grad = c.createLinearGradient(CX - BB_HW, 0, CX + BB_HW, 0);
        grad.addColorStop(0,    "#181410");
        grad.addColorStop(0.15, "#3d3022");
        grad.addColorStop(0.5,  "#4e3e2c");
        grad.addColorStop(0.85, "#3d3022");
        grad.addColorStop(1,    "#181410");
        bodyPath(); c.fillStyle = grad; c.fill();
        c.strokeStyle = "#6a5030"; c.lineWidth = 1.5; c.stroke();

        // Highlight strip on body face
        c.save();
        c.globalAlpha = 0.12;
        const hl = c.createLinearGradient(CX - BB_HW, 0, CX + BB_HW, 0);
        hl.addColorStop(0, "transparent"); hl.addColorStop(0.45, "white");
        hl.addColorStop(0.55, "white"); hl.addColorStop(1, "transparent");
        bodyPath(); c.fillStyle = hl; c.fill();
        c.restore();

        // Scale ticks on both edges
        for (let i = 0; i <= 10; i++) {
            const t  = i / 10;
            const y  = BT_Y + t * (BB_Y - BT_Y);
            const hw = BT_HW + t * (BB_HW - BT_HW);
            const ln = i % 5 === 0 ? 14 : (i % 2 === 0 ? 9 : 5);
            c.strokeStyle = i % 5 === 0 ? "#8a7050" : "#5a4030";
            c.lineWidth   = i % 5 === 0 ? 1.5 : 1;
            c.beginPath(); c.moveTo(CX-hw+4, y); c.lineTo(CX-hw+4+ln, y); c.stroke();
            c.beginPath(); c.moveTo(CX+hw-4, y); c.lineTo(CX+hw-4-ln, y); c.stroke();
        }

        // ── Pendulum (rotated around pivot) ──────────────────
        c.save();
        c.translate(CX, PY);
        c.rotate(angle);

        // Needle shadow
        c.save();
        c.shadowColor = "rgba(0,0,0,0.5)"; c.shadowBlur = 10; c.shadowOffsetX = 3;
        c.beginPath(); c.moveTo(0, NEEDLE_UP); c.lineTo(0, NEEDLE_DOWN);
        c.strokeStyle = "#999"; c.lineWidth = 6; c.stroke();
        c.restore();

        // Needle shaft gradient
        const ng = c.createLinearGradient(-3, 0, 3, 0);
        ng.addColorStop(0, "#b8b8b8"); ng.addColorStop(0.45, "#f2f2f2");
        ng.addColorStop(0.55, "#f2f2f2"); ng.addColorStop(1, "#b8b8b8");
        c.beginPath(); c.moveTo(0, NEEDLE_UP); c.lineTo(0, NEEDLE_DOWN);
        c.strokeStyle = ng; c.lineWidth = 3.5; c.stroke();

        // Weight (red bob)
        c.beginPath(); c.arc(0, WEIGHT_REL, 16, 0, Math.PI * 2);
        const wg = c.createRadialGradient(-5, WEIGHT_REL - 6, 2, 0, WEIGHT_REL, 16);
        wg.addColorStop(0, "#ff7878"); wg.addColorStop(1, "#a81010");
        c.fillStyle = wg; c.fill();
        c.strokeStyle = "#780000"; c.lineWidth = 1.2; c.stroke();
        // Shine on weight
        c.beginPath(); c.arc(-4, WEIGHT_REL - 5, 4, 0, Math.PI * 2);
        c.fillStyle = "rgba(255,255,255,0.25)"; c.fill();

        // Needle tip — glows on beat
        c.save();
        if (flash > 0) {
            c.shadowColor = `rgba(255,160,0,${flash * 0.95})`;
            c.shadowBlur  = 30 * flash;
        }
        c.beginPath(); c.arc(0, NEEDLE_UP, 5.5, 0, Math.PI * 2);
        c.fillStyle = flash > 0 ? `rgb(255,${Math.round(140 + 115*flash)},0)` : "#d4a830";
        c.fill();
        c.restore();

        c.restore(); // end pendulum rotation

        // Pivot
        c.beginPath(); c.arc(CX, PY, 9, 0, Math.PI * 2); c.fillStyle = "#3a3a3a"; c.fill();
        c.beginPath(); c.arc(CX, PY, 6, 0, Math.PI * 2);
        const pg = c.createRadialGradient(CX - 2, PY - 2, 1, CX, PY, 6);
        pg.addColorStop(0, "#d0d0d0"); pg.addColorStop(1, "#707070");
        c.fillStyle = pg; c.fill();
    }

    // ── Init ─────────────────────────────────────────────────
    setBpm(80);
    draw(0, 0);

    // ── Events ───────────────────────────────────────────────
    document.getElementById("metroMute").addEventListener("click", () => {
        muted = !muted;
        const btn = document.getElementById("metroMute");
        btn.textContent = muted ? "🔇" : "🔊";
        btn.classList.toggle("muted", muted);
    });

    document.getElementById("bpmSlider").addEventListener("input",  e => setBpm(+e.target.value));
    document.getElementById("bpmInput").addEventListener("change",  e => setBpm(+e.target.value));
    document.getElementById("bpmInput").addEventListener("input",   e => {
        const v = +e.target.value;
        if (v >= 40 && v <= 208) setBpm(v);
    });

    document.querySelectorAll(".preset-btn").forEach(btn => {
        btn.addEventListener("click", () => setBpm(+btn.dataset.bpm));
    });

    // Expose start/stop to timer
    window.metro = { start, stop };

})();
