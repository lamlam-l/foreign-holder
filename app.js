const tickerInput = document.getElementById("ticker");
const loadBtn = document.getElementById("loadBtn");
const periodGroup = document.getElementById("periodGroup");
const customRange = document.getElementById("customRange");
const startDateInput = document.getElementById("startDate");
const endDateInput = document.getElementById("endDate");
const messageBox = document.getElementById("messageBox");

const metricRecords = document.getElementById("metricRecords");
const metricRecordsMeta = document.getElementById("metricRecordsMeta");
const metricVolume = document.getElementById("metricVolume");
const metricValue = document.getElementById("metricValue");
const metricRoom = document.getElementById("metricRoom");

const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
const apiBase = isLocalHost ? "/api/foreign" : "/.netlify/functions/foreign-flow";

const state = {
  period: "current_month",
  ticker: "VNM",
  charts: {},
  loading: false,
};

const numberFmt = new Intl.NumberFormat("vi-VN");

function toISODate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function getRange(period) {
  const today = new Date();
  const end = endOfDay(today);
  let start;

  if (period === "current_year") {
    start = new Date(today.getFullYear(), 0, 1);
  } else if (period === "last_12_months") {
    start = new Date(today);
    start.setMonth(start.getMonth() - 12);
  } else if (period === "custom") {
    const customStart = startDateInput.value ? new Date(startDateInput.value) : null;
    const customEnd = endDateInput.value ? new Date(endDateInput.value) : null;
    return {
      start: customStart ? startOfDay(customStart) : null,
      end: customEnd ? endOfDay(customEnd) : null,
    };
  } else {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
  }

  return {
    start: startOfDay(start),
    end,
  };
}

function formatDateLabel(date) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(date);
}

function formatMonthLabel(date) {
  return new Intl.DateTimeFormat("vi-VN", {
    month: "2-digit",
    year: "2-digit",
  }).format(date);
}

function formatFullDate(date) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatLarge(value) {
  return numberFmt.format(Math.round(value));
}

function formatCompactNumber(value) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(1)} nghìn tỷ`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(1)} tỷ`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)} triệu`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)} nghìn`;
  return `${sign}${numberFmt.format(Math.round(abs))}`;
}

function updateSignedText(el, value, { showPlus = true } = {}) {
  if (!el) return;

  el.textContent = `${showPlus && value > 0 ? "+" : ""}${formatCompactNumber(value)}`;
  el.classList.remove("is-positive", "is-negative", "is-neutral");

  if (value > 0) {
    el.classList.add("is-positive");
  } else if (value < 0) {
    el.classList.add("is-negative");
  } else {
    el.classList.add("is-neutral");
  }
}

function shouldAggregateMonthly(period, range) {
  if (period === "last_12_months") return true;
  if (!range.start || !range.end) return false;
  const diffDays = (range.end.getTime() - range.start.getTime()) / 86400000;
  return diffDays > 183;
}

function setMessage(text, kind = "info") {
  messageBox.replaceChildren();
  const dot = document.createElement("span");
  dot.className = "dot";
  dot.style.background = kind === "error" ? "var(--danger)" : "var(--accent)";
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  messageBox.append(dot, paragraph);
}

function setLoading(isLoading) {
  state.loading = isLoading;
  document.body.classList.toggle("is-loading", isLoading);
  loadBtn.disabled = isLoading;
  loadBtn.textContent = isLoading ? "Đang tải..." : "Tải dữ liệu";
}

function updatePeriodUI() {
  periodGroup.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.period === state.period);
  });
  customRange.hidden = state.period !== "custom";
}

function setSummary(records, range, ticker, stats) {
  if (metricRecords) {
    metricRecords.textContent = formatLarge(records.length);
  }
  if (metricRecordsMeta) {
    metricRecordsMeta.textContent = "";
    metricRecordsMeta.hidden = true;
  }
  updateSignedText(metricVolume, stats.netVolume);
  updateSignedText(metricValue, stats.netValue);
  if (metricRoom) {
    if (records.length) {
      metricRoom.textContent = formatCompactNumber(records[records.length - 1].cfr);
      metricRoom.classList.remove("is-positive", "is-negative", "is-neutral");
    } else {
      metricRoom.textContent = "-";
      metricRoom.classList.remove("is-positive", "is-negative", "is-neutral");
    }
  }
}

function destroyChart(key) {
  if (state.charts[key]) {
    state.charts[key].destroy();
    state.charts[key] = null;
  }
}

function buildChartDefaults() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: {
        labels: {
          color: "#dfeaff",
          boxWidth: 12,
          boxHeight: 12,
          usePointStyle: true,
        },
      },
      tooltip: {
        backgroundColor: "rgba(4, 11, 22, 0.96)",
        borderColor: "rgba(167, 203, 255, 0.2)",
        borderWidth: 1,
        titleColor: "#fff",
        bodyColor: "#e9f2ff",
        padding: 12,
        callbacks: {
          label(context) {
            const raw = context.raw;
            const value = typeof raw === "number" ? raw : context.parsed.y;
            return `${context.dataset.label}: ${formatLarge(Math.abs(value))}`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { color: "rgba(167, 203, 255, 0.08)" },
        ticks: { color: "#9ab0d1", maxRotation: 0, autoSkip: true },
      },
      y: {
        grid: { color: "rgba(167, 203, 255, 0.08)" },
        ticks: {
          color: "#9ab0d1",
          callback(value) {
            return formatCompactNumber(Number(value));
          },
        },
      },
    },
  };
}

function createNetBarChart(canvas, labels, values, titleUnit) {
  return new Chart(canvas, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: `Mua - bán ${titleUnit}`,
          data: values,
          backgroundColor(context) {
            return context.raw >= 0 ? "rgba(110, 231, 200, 0.82)" : "rgba(255, 123, 123, 0.82)";
          },
          borderColor(context) {
            return context.raw >= 0 ? "rgba(110, 231, 200, 1)" : "rgba(255, 123, 123, 1)";
          },
          borderWidth: 1,
          borderRadius: 3,
          borderSkipped: false,
        },
      ],
    },
    options: {
      ...buildChartDefaults(),
      scales: {
        ...buildChartDefaults().scales,
        y: {
          ...buildChartDefaults().scales.y,
          stacked: false,
          beginAtZero: true,
          title: {
            display: true,
            text: `Mua - bán ${titleUnit}`,
            color: "#9ab0d1",
          },
        },
      },
    },
  });
}

function createRoomChart(canvas, labels, room) {
  const min = Math.min(...room);
  const max = Math.max(...room);
  const padding = Math.max((max - min) * 0.08, 1);

  return new Chart(canvas, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Room khối ngoại còn lại",
          data: room,
          tension: 0.28,
          borderColor: "rgba(143, 185, 255, 1)",
          backgroundColor: "rgba(143, 185, 255, 0.15)",
          fill: true,
          pointRadius: 2,
          pointHoverRadius: 5,
        },
      ],
    },
    options: {
      ...buildChartDefaults(),
      scales: {
        ...buildChartDefaults().scales,
        y: {
          ...buildChartDefaults().scales.y,
          min: Math.max(0, min - padding),
          max: max + padding,
          title: {
            display: true,
            text: "Room còn lại",
            color: "#9ab0d1",
          },
        },
      },
    },
  });
}

function aggregateByMonth(records) {
  const monthly = new Map();

  for (const item of records) {
    const key = `${item.date.getFullYear()}-${String(item.date.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthly.get(key) || {
      date: new Date(item.date.getFullYear(), item.date.getMonth(), 1),
      bfq: 0,
      sfq: 0,
      bfv: 0,
      sfv: 0,
      cfr: item.cfr,
    };

    bucket.bfq += item.bfq || 0;
    bucket.sfq += item.sfq || 0;
    bucket.bfv += item.bfv || 0;
    bucket.sfv += item.sfv || 0;
    bucket.cfr = item.cfr;
    monthly.set(key, bucket);
  }

  return Array.from(monthly.values()).sort((a, b) => a.date - b.date);
}

async function fetchPage(ticker, page, size) {
  const query = new URLSearchParams({
    ticker,
    page: String(page),
    size: String(size),
  });
  const response = await fetch(`${apiBase}?${query.toString()}`);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Yêu cầu thất bại với mã trạng thái ${response.status}`);
  }
  return response.json();
}

async function fetchAllQuotes(ticker) {
  const pageSize = 100;
  const first = await fetchPage(ticker, 0, pageSize);
  const total = Number(first.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pages = [first];

  const batchSize = 8;
  for (let page = 1; page < totalPages; page += batchSize) {
    const jobs = [];
    for (let i = page; i < Math.min(totalPages, page + batchSize); i += 1) {
      jobs.push(fetchPage(ticker, i, pageSize));
    }
    const result = await Promise.all(jobs);
    pages.push(...result);
  }

  return pages.flatMap((page) => page.data || []);
}

function normalizeRecords(records, range) {
  return records
    .map((item) => ({
      ...item,
      date: new Date(item.date * 1000),
    }))
    .filter((item) => {
      if (range.start && item.date < range.start) return false;
      if (range.end && item.date > range.end) return false;
      return true;
    })
    .sort((a, b) => a.date - b.date);
}

function updateCharts(records, range, period = state.period) {
  const useMonthly = shouldAggregateMonthly(period, range);
  const chartRecords = useMonthly ? aggregateByMonth(records) : records;
  const labels = chartRecords.map((item) => (useMonthly ? formatMonthLabel(item.date) : formatDateLabel(item.date)));
  const netVolume = chartRecords.map((item) => (item.bfq || 0) - (item.sfq || 0));
  const netValue = chartRecords.map((item) => (item.bfv || 0) - (item.sfv || 0));
  const roomLabels = records.map((item) => formatDateLabel(item.date));
  const room = records.map((item) => item.cfr);

  destroyChart("volume");
  destroyChart("value");
  destroyChart("room");

  state.charts.volume = createNetBarChart(
    document.getElementById("volumeChart"),
    labels,
    netVolume,
    "cổ phiếu"
  );
  state.charts.value = createNetBarChart(
    document.getElementById("valueChart"),
    labels,
    netValue,
    "VND"
  );
  state.charts.room = createRoomChart(document.getElementById("roomChart"), roomLabels, room);
}

async function loadData() {
  const ticker = tickerInput.value.trim().toUpperCase();
  if (!ticker) {
    setMessage("Vui lòng nhập mã cổ phiếu.", "error");
    return;
  }

  const range = getRange(state.period);
  if (state.period === "custom" && (!range.start || !range.end)) {
    setMessage("Khoảng ngày tuỳ chọn cần có cả ngày bắt đầu và ngày kết thúc.", "error");
    return;
  }

  setLoading(true);
  setMessage(`Đang tải dữ liệu ${ticker}...`);

  try {
    const rawRecords = await fetchAllQuotes(ticker);
    const filtered = normalizeRecords(rawRecords, range);

    if (!filtered.length) {
      destroyChart("volume");
      destroyChart("value");
      destroyChart("room");
      setSummary([], range, ticker, {
        netVolume: 0,
        buyVolume: 0,
        sellVolume: 0,
        netValue: 0,
        buyValue: 0,
        sellValue: 0,
      });
      setMessage(`Không tìm thấy dữ liệu của ${ticker} trong khoảng thời gian đã chọn.`, "error");
      return;
    }

    const stats = filtered.reduce(
      (acc, item) => {
        acc.buyVolume += item.bfq || 0;
        acc.sellVolume += item.sfq || 0;
        acc.buyValue += item.bfv || 0;
        acc.sellValue += item.sfv || 0;
        return acc;
      },
      {
        buyVolume: 0,
        sellVolume: 0,
        buyValue: 0,
        sellValue: 0,
      }
    );

    stats.netVolume = stats.buyVolume - stats.sellVolume;
    stats.netValue = stats.buyValue - stats.sellValue;

    updateCharts(filtered, range, state.period);
    setSummary(filtered, range, ticker, stats);
    setMessage(`Đang hiển thị ${filtered.length} phiên của ${ticker} từ ${formatFullDate(range.start)} đến ${formatFullDate(range.end)}.`);

    state.ticker = ticker;
    localStorage.setItem("foreign-flow-ticker", ticker);
    localStorage.setItem("foreign-flow-period", state.period);
    if (state.period === "custom") {
      localStorage.setItem("foreign-flow-start", startDateInput.value);
      localStorage.setItem("foreign-flow-end", endDateInput.value);
    }
  } catch (error) {
    destroyChart("volume");
    destroyChart("value");
    destroyChart("room");
    setMessage(error.message || "Không thể tải dữ liệu.", "error");
  } finally {
    setLoading(false);
  }
}

function initFromStorage() {
  const savedTicker = localStorage.getItem("foreign-flow-ticker");
  const savedPeriod = localStorage.getItem("foreign-flow-period");
  const savedStart = localStorage.getItem("foreign-flow-start");
  const savedEnd = localStorage.getItem("foreign-flow-end");

  if (savedTicker) tickerInput.value = savedTicker;
  if (savedPeriod) state.period = savedPeriod;
  if (savedStart) startDateInput.value = savedStart;
  if (savedEnd) endDateInput.value = savedEnd;

  const today = new Date();
  if (!startDateInput.value) {
    const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    startDateInput.value = toISODate(firstOfMonth);
  }
  if (!endDateInput.value) {
    endDateInput.value = toISODate(today);
  }

  updatePeriodUI();
}

periodGroup.addEventListener("click", (event) => {
  const btn = event.target.closest(".seg-btn");
  if (!btn) return;
  state.period = btn.dataset.period;
  updatePeriodUI();
  localStorage.setItem("foreign-flow-period", state.period);
  if (state.period !== "custom") {
    loadData();
  }
});

loadBtn.addEventListener("click", loadData);
tickerInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") loadData();
});

startDateInput.addEventListener("change", () => {
  if (state.period === "custom") localStorage.setItem("foreign-flow-start", startDateInput.value);
  if (state.period === "custom" && startDateInput.value && endDateInput.value) {
    loadData();
  }
});

endDateInput.addEventListener("change", () => {
  if (state.period === "custom") localStorage.setItem("foreign-flow-end", endDateInput.value);
  if (state.period === "custom" && startDateInput.value && endDateInput.value) {
    loadData();
  }
});

initFromStorage();
loadData();
