<template>
  <div v-if="error" class="error-msg">
    <el-text type="danger">{{ error }}</el-text>
  </div>
  <el-space wrap>
    <el-text class="mx-1" type="info">
      当前电压：<el-text class="mx-1" type="success">{{ voltage }}</el-text> V
    </el-text>
    <el-text class="mx-1" type="info">
      充电电流：<el-text class="mx-1" :type="currentColor">{{ current }}</el-text> A
    </el-text>
  </el-space>
</template>

<script setup>
import axios from "axios";
import { computed, onMounted, onUnmounted, ref } from "vue";

const endpoint = "http://192.168.88.36/json?view=sensorupdate&tasknr=2";
const voltage = ref("--");
const current = ref("--");
const currentColor = computed(() => Number(current.value) < 0 ? "danger" : "success");
const error = ref("");
let refreshTimer;

const formatValue = (item) => {
  if (!item || !Number.isFinite(item.Value)) {
    throw new Error("接口响应缺少有效的电压或电流数据");
  }

  const decimals = item.NrDecimals;
  return Number.isInteger(decimals) && decimals >= 0 && decimals <= 100
    ? item.Value.toFixed(decimals)
    : String(item.Value);
};

const fetchStationData = async () => {
  try {
    const response = await axios.get(endpoint, { timeout: 9000 });
    const taskValues = response.data && response.data.TaskValues;
    if (!Array.isArray(taskValues)) {
      throw new Error("接口响应格式无效，未找到 TaskValues");
    }

    const voltageValue = taskValues.find((item) => item.Name === "Voltage");
    const currentValue = taskValues.find((item) => item.Name === "Current");
    const nextVoltage = formatValue(voltageValue);
    const nextCurrent = formatValue(currentValue);

    voltage.value = nextVoltage;
    current.value = nextCurrent;
    error.value = "";
  } catch (requestError) {
    error.value = `获取电站数据失败：${requestError.message}`;
  }
};

onMounted(() => {
  fetchStationData();
  refreshTimer = window.setInterval(fetchStationData, 60000);
});

onUnmounted(() => {
  window.clearInterval(refreshTimer);
});
</script>
