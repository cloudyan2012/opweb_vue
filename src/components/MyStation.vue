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
      </el-space>
      <el-button
        class="refresh-button"
        circle
        aria-label="刷新电站数据"
        title="刷新电站数据"
        :loading="refreshing"
        @click="refreshCard"
      >
        ↻
      </el-button>
    </header>

    <div class="chart-toolbar">
      <el-radio-group v-model="chartType" size="small" aria-label="图表类型">
        <el-radio-button label="line">功率折线</el-radio-button>
        <el-radio-button label="bar">电压柱状</el-radio-button>
      </el-radio-group>
      <el-select v-model="selectedRange" class="range-select" size="small" aria-label="时间范围">
        <el-option label="当天" value="today" />
        <el-option
          v-for="date in availableDates"
          :key="date"
          :label="date === todayKey ? `当天 (${date})` : date"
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
      共 {{ visibleSamples.length }} 采样点，最近更新 {{ lastUpdated || "--:--" }}
    </footer>
    <div v-if="sensorError" class="error-message">
      <el-text type="danger">{{ sensorError }}</el-text>
    </div>
  </section>
</template>

<script setup>
import axios from "axios";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import echarts from "@/comm/echarts";

const sensorEndpoint = "http://192.168.88.36/json?view=sensorupdate&tasknr=2";
const powerEndpoint = "https://op1.lan:10443/cgi-bin/spower";
const voltage = ref("--");
const current = ref("--");
const sensorError = ref("");
const chartError = ref("");
const samples = ref([]);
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
  [...new Set(samples.value.map((sample) => sample.date))]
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
  if (selectedRange.value === "today") return "当天暂无数据";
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
  const series = {
    name: isPowerChart ? "发电功率" : "电压",
    type: isPowerChart ? "line" : "bar",
    data: values,
    animation: false,
    smooth: true,
    showSymbol: false,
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
          itemStyle: { color: "#2563eb", borderRadius: [4, 4, 0, 0] },
          markPoint: {
            symbolSize: 42,
            label: { formatter: "{b}: {c}" },
            data: [
              { name: "最低", coord: [minIndex, values[minIndex]], value: values[minIndex] },
              { name: "最高", coord: [maxIndex, values[maxIndex]], value: values[maxIndex] }
            ]
          }
        })
  };

  chartInstance.setOption({
    animation: false,
    color: ["#2563eb"],
    grid: { left: 44, right: 16, top: 24, bottom: 42 },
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
    const response = await axios.get(sensorEndpoint, { timeout: 9000 });
    const taskValues = response.data && response.data.TaskValues;
    if (!Array.isArray(taskValues)) throw new Error("接口响应格式无效，未找到 TaskValues");
    voltage.value = formatSensorValue(taskValues.find((item) => item.Name === "Voltage"));
    current.value = formatSensorValue(taskValues.find((item) => item.Name === "Current"));
    sensorError.value = "";
  } catch (requestError) {
    sensorError.value = `获取电站实时数据失败：${requestError.message}`;
  }
}

async function fetchPowerData() {
  try {
    const response = await fetch(powerEndpoint, { cache: "no-store" });
    if (!response.ok) throw new Error(`接口请求失败（HTTP ${response.status}）`);
    const data = await response.json();
    timeZone.value = data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    samples.value = parsePowerResponse(data);
    lastUpdated.value = formatClock(Date.now(), timeZone.value);
    chartError.value = "";
  } catch (requestError) {
    if (requestError instanceof TypeError && requestError.message.toLowerCase().includes("fetch")) {
      chartError.value =
        "获取发电曲线失败：Failed to fetch。常见原因：自签名证书未信任（请在新标签页打开接口并信任证书）；跨域被拦截（需服务端返回 Access-Control-Allow-Origin 或同源部署）。";
    } else {
      chartError.value = `获取发电曲线失败：${requestError.message}`;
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

.refresh-button {
  flex: 0 0 auto;
  color: #2563eb;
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
