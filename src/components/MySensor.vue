<template>
  <div v-if="error">
    <el-text type="danger">{{ error }}</el-text>
  </div>
  <el-space wrap>
    <el-text class="mx-1" type="info">
      房间温度：<el-text class="mx-1" type="success">{{ temp }}</el-text> °C
    </el-text>
    <el-text class="mx-1" type="info">
      湿度：<el-text class="mx-1" type="success">{{ hum }}</el-text>%
    </el-text>
  </el-space>
</template>


<script setup>
import axios from "axios";
import { onMounted, ref } from "vue";

const endpoint = "http://192.168.88.36/json?view=sensorupdate&tasknr=1";
const temp = ref("--");
const hum = ref("--");
const error = ref("");

const formatValue = (item) => {
  if (!item || !Number.isFinite(item.Value)) {
    throw new Error("接口响应缺少有效的温度或湿度数据");
  }

  const decimals = item.NrDecimals;
  return Number.isInteger(decimals) && decimals >= 0 && decimals <= 100
    ? item.Value.toFixed(decimals)
    : String(item.Value);
};

const fetchSensorData = async () => {
  try {
    const response = await axios.get(endpoint, { timeout: 9000 });
    const taskValues = response.data && response.data.TaskValues;
    if (!Array.isArray(taskValues)) {
      throw new Error("接口响应格式无效，未找到 TaskValues");
    }

    const temperature = taskValues.find((item) => item.Name === "Temperature");
    const humidity = taskValues.find((item) => item.Name === "Humidity");
    const nextTemp = formatValue(temperature);
    const nextHum = formatValue(humidity);

    temp.value = nextTemp;
    hum.value = nextHum;
    error.value = "";
  } catch (requestError) {
    error.value = `获取温湿度数据失败：${requestError.message}`;
  }
};

onMounted(fetchSensorData);
</script>
