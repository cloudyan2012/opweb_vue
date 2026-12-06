<template>
  <section class="station-panel">
    <header class="station-header">
      <el-space wrap class="station-readings">
        <el-text type="info">
          当前电压：<el-text type="success">{{ voltage }}</el-text> V
        </el-text>
        <el-text type="info">
          充电电流：<el-text :type="currentColor">{{ current }}</el-text> A
        </el-text>
        <!-- 传感器数据 60s 轮询刷新，失败提示用内联文案避免弹窗刷屏 -->
        <el-text v-if="sensorError" type="danger" size="small">{{ sensorError }}</el-text>
      </el-space>
    </header>

    <div class="chart-toolbar">
      <el-radio-group v-model="chartType" size="small" aria-label="图表类型">
        <el-radio-button label="line">功率折线</el-radio-button>
        <el-radio-button label="bar">电压柱状</el-radio-button>
      </el-radio-group>
      <el-select v-model="selectedRange" class="range-select" size="small" aria-label="时间范围">
        <el-option label="今天" value="today" />
        <el-option
          v-for="date in availableDates"
          :key="date"
          :label="date === todayKey ? `今天 (${date})` : date"
          :value="date"
        />
        <el-option label="全部" value="all" />
      </el-select>
    </div>

    <div class="metric-card">
      <span class="metric-label">总发电估算</span>
      <strong>{{ estimatedEnergy }}</strong>
      <span class="metric-unit">kWh</span>
    </div>

    <div class="chart-container">
      <div v-if="chartError" class="chart-message error-message">
        <el-text type="danger">{{ chartError }}</el-text>
      </div>
      <div v-else-if="!visibleSamples.length" class="chart-message">
        {{ emptyMessage }}
      </div>
      <div v-show="visibleSamples.length" ref="chartDom" class="station-chart"></div>
    </div>

    <footer class="chart-footer">
      图表共 {{ visibleSamples.length }} 采样点，更新于 {{ lastUpdated || "--:--" }}
    </footer>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import echarts from "@/comm/echarts";
import req from "@/comm/request";

// 走同源 CGI 代理：HTTPS 页面直接请求 HTTP 接口会被浏览器当作混合内容拦截。
// 统一走 req 实例（baseURL 默认 /cgi-bin/），因此这里只写 /sensor?...。
const sensorEndpoint = "/sensor?tasknr=2";
const voltage = ref("--");
const current = ref("--");
const sensorError = ref("");
const chartError = ref("");
const samples = ref([]);
const recordDates = ref([]);
const chartType = ref("line");
const selectedRange = ref("today");
const timeZone = ref(Intl.DateTimeFormat().resolvedOptions().timeZone);
const refreshing = ref(false);
const lastUpdated = ref("");
const chartDom = ref(null);
let chartInstance;
let refreshTimer;

const currentColor = computed(() => Number(current.value) < 0 ? "danger" : "success");
const todayKey = computed(() => getTodayKey(timeZone.value));
const availableDates = computed(() =>
  [...new Set(recordDates.value)]
    .filter((date) => date !== todayKey.value)
    .sort()
);
const visibleSamples = computed(() => {
  if (selectedRange.value === "all") return samples.value;
  const date = selectedRange.value === "today" ? todayKey.value : selectedRange.value;
  return samples.value.filter((sample) => sample.date === date);
});
const estimatedEnergy = computed(() => {
  let wattHours = 0;
  for (let index = 1; index < visibleSamples.value.length; index += 1) {
    const previous = visibleSamples.value[index - 1];
    const next = visibleSamples.value[index];
    const elapsedHours = (next.timestamp - previous.timestamp) / 3600000;
    if (elapsedHours <= 0) continue;

    const previousPower = Math.max(0, previous.power);
    const nextPower = Math.max(0, next.power);
    wattHours += ((previousPower + nextPower) / 2) * elapsedHours;
  }
  return (wattHours / 1000).toFixed(3);
});
const emptyMessage = computed(() => {
  if (selectedRange.value === "today") return "今天暂无数据";
  if (selectedRange.value === "all") return "暂无数据";
  return `${selectedRange.value} 暂无数据`;
});

function getTodayKey(timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function formatClock(timestamp, timeZone) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(new Date(timestamp));
}

function dateInTimeZone(timestamp, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date(timestamp));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function dateTimeInTimeZone(date, hour, minute, second, timeZone) {
  const [year, month, day] = date.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute, second);
  let timestamp = target;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const parts = formatter.formatToParts(new Date(timestamp));
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    const represented = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
      Number(values.second)
    );
    timestamp += target - represented;
  }
  return timestamp;
}

function parseTimestamp(time, date, timeZone) {
  if (typeof time === "number" || /^\d{10}(?:\d{3})?$/.test(String(time))) {
    const value = Number(time);
    if (![10, 13].includes(String(Math.trunc(value)).length)) {
      throw new Error("仅支持 10 位或 13 位采样时间戳");
    }
    const timestamp = String(Math.trunc(value)).length === 10 ? value * 1000 : value;
    if (!Number.isFinite(timestamp)) throw new Error("采样时间戳无效");
    return {
      timestamp,
      date: dateInTimeZone(timestamp, timeZone),
      labelTime: formatClock(timestamp, timeZone)
    };
  }

  const timeText = String(time || "");
  const match = timeText.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match || !date) throw new Error(`无法解析采样时间：${timeText || "(空)"}`);
  const [, hour, minute, second = "0"] = match;
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) {
    throw new Error(`采样时间超出有效范围：${timeText}`);
  }
  const timestamp = dateTimeInTimeZone(
    date,
    Number(hour),
    Number(minute),
    Number(second),
    timeZone
  );
  if (!Number.isFinite(timestamp)) throw new Error(`无法解析采样时间：${timeText}`);
  return { timestamp, date, labelTime: timeText };
}

function parsePowerResponse(data) {
  if (!data || !Array.isArray(data.records)) {
    throw new Error("接口响应格式无效，未找到 records");
  }
  const timeZone = data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const parsed = [];

  data.records.forEach((record) => {
    if (!record || !Array.isArray(record.samples)) {
      throw new Error("接口响应格式无效，records 中缺少 samples");
    }
    record.samples.forEach((sample) => {
      const voltageRaw = sample && sample.voltage;
      const currentRaw = sample && sample.current;
      const voltageValue = Number(voltageRaw);
      const currentValue = Number(currentRaw);
      if (
        voltageRaw === null || voltageRaw === undefined || voltageRaw === "" ||
        currentRaw === null || currentRaw === undefined || currentRaw === "" ||
        !Number.isFinite(voltageValue) || !Number.isFinite(currentValue)
      ) {
        throw new Error("接口响应包含无效的电压或电流采样值");
      }
      const parsedTime = parseTimestamp(sample.time, record.date, timeZone);
      parsed.push({
        ...parsedTime,
        voltage: voltageValue,
        current: currentValue,
        power: voltageValue * currentValue
      });
    });
  });
  return parsed.sort((a, b) => a.timestamp - b.timestamp);
}

function updateChart() {
  if (!chartInstance || !visibleSamples.value.length) return;
  const isPowerChart = chartType.value === "line";
  const values = visibleSamples.value.map((sample) => isPowerChart ? sample.power : sample.voltage);
  const minIndex = values.indexOf(Math.min(...values));
  const maxIndex = values.indexOf(Math.max(...values));
  const unit = isPowerChart ? "W" : "V";
  const makeMarkPoint = (name, index) => ({
    name,
    coord: [index, values[index]],
    value: values[index],
    symbol: "circle",
    symbolSize: 9,
    label: {
      show: true,
      position: "top",
      distance: 6,
      formatter: `${name}\n${Number(values[index]).toFixed(2)} ${unit}`,
      color: "#2563eb",
      fontSize: 11,
      lineHeight: 14
    }
  });
  // 只有一个采样点或所有值相同时，最高与最低是同一个点，只标一次
  const markPointData = minIndex === maxIndex
    ? [makeMarkPoint("最高/最低", maxIndex)]
    : [makeMarkPoint("最低", minIndex), makeMarkPoint("最高", maxIndex)];
  const series = {
    name: isPowerChart ? "发电功率" : "电压",
    type: isPowerChart ? "line" : "bar",
    data: values,
    animation: false,
    smooth: true,
    showSymbol: false,
    markPoint: {
      animation: false,
      data: markPointData
    },
    ...(isPowerChart
      ? {
          lineStyle: { color: "#2563eb", width: 2 },
          itemStyle: { color: "#2563eb" },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(37, 99, 235, 0.30)" },
                { offset: 1, color: "rgba(37, 99, 235, 0.02)" }
              ]
            }
          }
        }
      : {
          barMaxWidth: 24,
          itemStyle: { color: "#2563eb", borderRadius: [4, 4, 0, 0] }
        })
  };

  chartInstance.setOption({
    animation: false,
    color: ["#2563eb"],
    grid: { left: 44, right: 16, top: 40, bottom: 42 },
    tooltip: {
      trigger: "axis",
      valueFormatter: (value) => `${Number(value).toFixed(2)} ${isPowerChart ? "W" : "V"}`
    },
    xAxis: {
      type: "category",
      boundaryGap: !isPowerChart,
      data: visibleSamples.value.map((sample) =>
        selectedRange.value === "all"
          ? `${sample.date} ${sample.labelTime}`
          : sample.labelTime
      ),
      axisLabel: { color: "#64748b", hideOverlap: true }
    },
    yAxis: {
      type: "value",
      name: isPowerChart ? "W" : "V",
      nameTextStyle: { color: "#64748b" },
      axisLabel: { color: "#64748b" },
      splitLine: { lineStyle: { color: "#e8eef5" } }
    },
    series: [series]
  }, true);
  nextTick(() => chartInstance && chartInstance.resize());
}

function formatSensorValue(item) {
  if (!item || !Number.isFinite(item.Value)) {
    throw new Error("接口响应缺少有效的电压或电流数据");
  }
  return Number.isInteger(item.NrDecimals) && item.NrDecimals >= 0 && item.NrDecimals <= 100
    ? item.Value.toFixed(item.NrDecimals)
    : String(item.Value);
}

async function fetchSensorData() {
  try {
    // req 的响应拦截器已直接返回 body，无需再取一层 .data
    const data = await req.get(sensorEndpoint);
    const taskValues = data && data.TaskValues;
    if (!Array.isArray(taskValues)) throw new Error("接口响应格式无效，未找到 TaskValues");
    voltage.value = formatSensorValue(taskValues.find((item) => item.Name === "Voltage"));
    current.value = formatSensorValue(taskValues.find((item) => item.Name === "Current"));
    sensorError.value = "";
  } catch (requestError) {
    console.error(requestError);
    const message = typeof requestError === "string" ? requestError : requestError.message;
    sensorError.value = `电压/电流获取失败：${message}`;
  }
}

async function fetchPowerData() {
  try {
    const data = await req.get("/spower");
    timeZone.value = data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    samples.value = parsePowerResponse(data);
    recordDates.value = data.records
      .map((record) => record.date)
      .filter((date) => typeof date === "string" && date);
    const latestSample = samples.value[samples.value.length - 1];
    lastUpdated.value = latestSample
      ? formatClock(latestSample.timestamp, timeZone.value)
      : "";
    chartError.value = "";
  } catch (requestError) {
    if (
      requestError instanceof TypeError && requestError.message.toLowerCase().includes("fetch") ||
      typeof requestError === "string" && requestError.includes("获取返回码异常")
    ) {
      chartError.value =
        "获取发电曲线失败：无法连接服务，请检查路由器 Web 服务是否正常";
    } else {
      const message = typeof requestError === "string" ? requestError : requestError.message;
      chartError.value = `获取发电曲线失败：${message}`;
    }
  }
}

async function refreshCard() {
  if (refreshing.value) return;
  refreshing.value = true;
  try {
    await Promise.all([fetchSensorData(), fetchPowerData()]);
  } finally {
    refreshing.value = false;
  }
}

function resizeChart() {
  chartInstance && chartInstance.resize();
}

watch([visibleSamples, chartType], updateChart, { deep: true });

onMounted(() => {
  chartInstance = echarts.init(chartDom.value);
  refreshCard();
  refreshTimer = window.setInterval(refreshCard, 60000);
  window.addEventListener("resize", resizeChart);
});

onBeforeUnmount(() => {
  window.clearInterval(refreshTimer);
  window.removeEventListener("resize", resizeChart);
  chartInstance && chartInstance.dispose();
});
</script>

<style scoped>
.station-panel {
  width: 100%;
  min-width: 0;
  color: #1e293b;
}

.station-header,
.chart-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.station-readings {
  min-width: 0;
}

.chart-toolbar {
  flex-wrap: wrap;
  margin: 14px 0 12px;
}

.range-select {
  width: 150px;
}

.metric-card {
  display: flex;
  align-items: baseline;
  gap: 7px;
  padding: 12px 14px;
  border-radius: 8px;
  background: #f1f5f9;
}

.metric-label {
  color: #64748b;
  font-size: 13px;
}

.metric-card strong {
  color: #2563eb;
  font-size: 24px;
  font-weight: 650;
}

.metric-unit {
  color: #64748b;
  font-size: 13px;
}

.chart-container {
  position: relative;
  min-height: 230px;
  margin-top: 8px;
  background: #f8fafc;
  border-radius: 8px;
}

.station-chart {
  width: 100%;
  height: 230px;
}

.chart-message {
  display: flex;
  min-height: 230px;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  color: #64748b;
  text-align: center;
  font-size: 14px;
}

.error-message {
  color: #dc2626;
  font-size: 12px;
  line-height: 1.6;
}

.chart-footer {
  padding-top: 9px;
  color: #64748b;
  font-size: 12px;
}

@media (max-width: 480px) {
  .station-header {
    align-items: flex-start;
  }

  .chart-toolbar {
    align-items: flex-start;
  }

  .range-select {
    flex: 1 1 120px;
    width: auto;
  }

  .metric-card {
    padding: 10px 12px;
  }

  .metric-card strong {
    font-size: 20px;
  }

  .station-chart,
  .chart-message,
  .chart-container {
    min-height: 200px;
    height: 200px;
  }

  .chart-message {
    height: auto;
  }
}
</style>
