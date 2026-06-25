// ─── Timer state ───────────────────────────────────────────

let workTime  = 25 * 60;
let breakTime = 5 * 60;
let timeLeft  = workTime;

let timer        = null;
let isPaused     = false;
let isBreak      = false;
let timerRunning = false;

const timerDisplay  = document.getElementById("timer");
const taskInput     = document.getElementById("taskName");
const clockAudio    = document.getElementById("clockAudio");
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

    // Start clock sound if enabled
    if (document.getElementById("clockEnabled").checked) {
        clockAudio.play().catch(() => {});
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
            playAlarm();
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
    statusEl.textContent  = "Выберите задание и нажмите «Старт»";
    updateTimer();
    updateProgress();

    clockAudio.pause();
    clockAudio.currentTime = 0;
}

// ─── Save ──────────────────────────────────────────────────

function savePomodoro() {
    const now   = new Date();
    const entry = {
        task:      taskInput.value || "Other",
        date:      now.toLocaleDateString("ru-RU"),
        time:      now.toLocaleTimeString("ru-RU"),
        timestamp: now.getTime()
    };
    const history = getHistory();
    history.unshift(entry);
    localStorage.setItem("history", JSON.stringify(history));
    syncEntryToSheets(entry);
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
            <strong>${escHtml(item.task)}</strong>
            <span class="task-date">${item.date}, ${item.time}</span>
        </li>`).join("");
}

function escHtml(str) {
    return String(str).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

function loadStatistics() { renderStats(); }

// ─── Google Sheets sync ────────────────────────────────────

function getSheetsUrl() { return localStorage.getItem("sheetsUrl") || ""; }

function sheetsGET(url) {
    return fetch(url).then(r => r.json());
}

function sheetsPOST(url, body) {
    // Content-Type: text/plain — избегаем CORS preflight
    return fetch(url, {
        method:  "POST",
        headers: { "Content-Type": "text/plain" },
        body:    JSON.stringify(body)
    });
}

/** Записать один помидор в Sheets (fire-and-forget) */
function syncEntryToSheets(entry) {
    const url = getSheetsUrl();
    if (!url) return;
    sheetsPOST(url, { action: "save", entry }).catch(() => {});
}

/** Очистить таблицу (fire-and-forget) */
function clearSheetsData() {
    const url = getSheetsUrl();
    if (!url) return;
    sheetsPOST(url, { action: "clear" }).catch(() => {});
}

function setSheetStatus(status, errorMsg) {
    const dot  = document.getElementById("sheetsDot");
    const text = document.getElementById("sheetsStatusText");
    const err  = document.getElementById("sheetsError");
    if (!dot) return;
    const labels = {
        off:        "Не подключено",
        connecting: "Подключение…",
        ok:         "Подключено ✓",
        error:      "Ошибка подключения"
    };
    dot.className    = "sheets-dot sheets-dot--" + status;
    text.textContent = labels[status] || "";
    if (err) err.textContent = status === "error" ? (errorMsg || "Проверьте URL и настройки деплоя") : "";
}

async function connectToSheets(url) {
    setSheetStatus("connecting");
    try {
        const data = await sheetsGET(url);
        if (!data.ok) throw new Error(data.error || "Неверный ответ");

        localStorage.setItem("sheetsUrl", url);

        if (data.data && data.data.length > 0) {
            // Sheets → localStorage (Sheets — источник правды)
            localStorage.setItem("history", JSON.stringify(data.data));
            renderStats();
        } else {
            // Таблица пуста → загружаем в неё локальную историю
            const local = getHistory();
            for (const entry of [...local].reverse()) {
                await sheetsPOST(url, { action: "save", entry });
            }
        }
        setSheetStatus("ok");
    } catch (e) {
        setSheetStatus("error", e.message);
    }
}

// ─── Timer event listeners ─────────────────────────────────

document.getElementById("startBtn").addEventListener("click", startTimer);
document.getElementById("pauseBtn").addEventListener("click", pauseTimer);
document.getElementById("continueBtn").addEventListener("click", resumeTimer);
document.getElementById("stopBtn").addEventListener("click", stopTimer);
document.getElementById("clearStatsBtn").addEventListener("click", () => {
    if (confirm("Очистить всю статистику?")) {
        localStorage.removeItem("history");
        clearSheetsData();
        renderStats();
    }
});

// Toggle clock sound while timer is running
document.getElementById("clockEnabled").addEventListener("change", e => {
    if (!timerRunning) return;
    if (e.target.checked) clockAudio.play().catch(() => {});
    else { clockAudio.pause(); clockAudio.currentTime = 0; }
});

document.getElementById("clockMute").addEventListener("click", () => {
    clockAudio.muted = !clockAudio.muted;
    document.getElementById("clockMute").textContent = clockAudio.muted ? "🔇" : "🔊";
});

// ─── Alarm ─────────────────────────────────────────────────

function playAlarm() {
    try {
        const ac  = new (window.AudioContext || window.webkitAudioContext)();
        const now = ac.currentTime;

        // C major arpeggio ascending, repeated — pleasant but attention-grabbing
        // C5 · E5 · G5 · C6 · G5 · E5 · C5
        const seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 523.25];
        seq.forEach((freq, i) => {
            const t    = now + i * 0.22;
            const osc  = ac.createOscillator();
            const gain = ac.createGain();
            osc.type = "sine";
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.6, t + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
            osc.connect(gain);
            gain.connect(ac.destination);
            osc.start(t);
            osc.stop(t + 0.8);
        });
    } catch (_) {}
}


// ─── Sheets UI init ────────────────────────────────────────

(function initSheets() {
    const input = document.getElementById("sheetsUrlInput");
    const saved = getSheetsUrl();

    if (saved) {
        input.value = saved;
        setSheetStatus("connecting");
        sheetsGET(saved)
            .then(data => {
                if (!data.ok) throw new Error();
                if (data.data && data.data.length > 0) {
                    localStorage.setItem("history", JSON.stringify(data.data));
                    renderStats();
                }
                setSheetStatus("ok");
            })
            .catch(() => setSheetStatus("error"));
    } else {
        setSheetStatus("off");
    }

    document.getElementById("sheetsConnectBtn").addEventListener("click", () => {
        const url = input.value.trim();
        if (url) connectToSheets(url);
    });

    document.getElementById("sheetsDisconnectBtn").addEventListener("click", () => {
        localStorage.removeItem("sheetsUrl");
        input.value = "";
        setSheetStatus("off");
    });

    // Подключение по Enter
    input.addEventListener("keydown", e => {
        if (e.key === "Enter") {
            const url = input.value.trim();
            if (url) connectToSheets(url);
        }
    });
})();
