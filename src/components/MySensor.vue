<template>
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
import req from "@/comm/request";
import { ElMessage } from "element-plus";
import { onMounted, ref } from "vue";

// 走同源 CGI 代理：页面部署在 HTTPS(10443) 上，直接请求 HTTP 接口会被浏览器
// 当作混合内容(Mixed Content)拦截，必须经由路由器上的 /cgi-bin/sensor 转发。
// 使用统一 req 实例（baseURL 默认 /cgi-bin/），因此这里只写 /sensor?...。
const endpoint = "/sensor?tasknr=1";
const temp = ref("--");
const hum = ref("--");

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
    // req 的响应拦截器已直接返回 body，无需再取一层 .data
    const data = await req.get(endpoint);
    const taskValues = data && data.TaskValues;
    if (!Array.isArray(taskValues)) {
      throw new Error("接口响应格式无效，未找到 TaskValues");
    }

    const temperature = taskValues.find((item) => item.Name === "Temperature");
    const humidity = taskValues.find((item) => item.Name === "Humidity");
    const nextTemp = formatValue(temperature);
    const nextHum = formatValue(humidity);

    temp.value = nextTemp;
    hum.value = nextHum;
  } catch (requestError) {
    console.error(requestError);
    const message = typeof requestError === "string" ? requestError : requestError.message;
    ElMessage.error(`获取传感器数据失败：${message}`);
  }
};

onMounted(fetchSensorData);
</script>
