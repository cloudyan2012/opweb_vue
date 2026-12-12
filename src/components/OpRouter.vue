<template>
<!-- 获取失败不显示红字，保留上一次成功读数；无数据时为 -- -->
<el-space wrap>
  <el-text class="mx-1" type="info">设备温度：<el-text class="mx-1" :type="sensor_color">{{ sensor_op }} </el-text>
  </el-text>
  <el-text class="mx-1" type="info"> 运行时间：<el-text class="mx-1" type="success">{{ runtime_op }}</el-text>
  </el-text>
</el-space>
</template>

<script setup>
import req from "../comm/request";
import { onMounted, ref, watch } from "vue";

const sensor_op = ref("--");
const sensor_color = ref("success");
const runtime_op = ref("--");

const formatRuntime = (seconds) => {
  if (!Number.isFinite(Number(seconds))) return "--";
  const days = Math.floor(seconds / (24 * 3600));
  const hours = Math.floor((seconds % (24 * 3600)) / 3600);
  return `${days}天${hours}小时`;
};

const getOpStat = async () => {
  try {
    const res = await req.get("/oprouter");
    sensor_op.value = res.r_wendu ?? "--";
    runtime_op.value = formatRuntime(res.r_time);
  } catch (error) {
    // 失败只留控制台日志，界面保持 -- / 上一次读数，避免红字撑开卡片
    console.error(error);
  }
};
onMounted(getOpStat);

watch(sensor_op, (newValue) => {
  // r_wendu 来自 CGI 的 JSON 数值，Number() 兜底防字符串隐式转换
  if (Number(newValue) > 75) {
    sensor_color.value = "danger";
  } else {
    sensor_color.value = "success";
  }
});
</script>
