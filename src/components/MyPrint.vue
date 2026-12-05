<template>
  <el-text class="mx-1" type="info">累计打印：</el-text><el-text class="mx-1" type="success">{{ printCount }}</el-text>
  <el-text class="mx-1" type="info">黑白：</el-text><el-text class="mx-1" type="success">{{ blackCount }} </el-text>
  <el-text class="mx-1" type="info">彩色：</el-text><el-text class="mx-1" type="success">{{ colorCount }}</el-text><br/>
  <el-text v-show="!stats" class="mx-1" type="warning">当前打印机离线,以上为历史信息</el-text>
</template>

<script>
import req from "@/comm/request";
import { computed, ref } from 'vue';

export default {
  setup() {
    const stats = ref(false);
    const printCount = ref("--");
    const colorCount = ref("--");
    
    const blackCount = computed(() =>
      printCount.value === "--" || colorCount.value === "--"
        ? "--"
        : printCount.value - colorCount.value
    );

    const fetchPrintData = async () => {
      try {
        const res = await req.get('/print');
        if (
          !res ||
          res.p_all === null || res.p_all === undefined || res.p_all === "" ||
          res.p_color === null || res.p_color === undefined || res.p_color === "" ||
          !Number.isFinite(Number(res.p_all)) ||
          !Number.isFinite(Number(res.p_color))
        ) {
          throw new Error("接口响应缺少打印计数");
        }
        stats.value = res.online;
        printCount.value = res.p_all;
        colorCount.value = res.p_color;
      } catch (error) {
        printCount.value = "--";
        colorCount.value = "--";
        console.error('获取打印机数据失败:', error);
      }
    };

    fetchPrintData();

    return {
      stats,
      printCount,
      blackCount,
      colorCount
    };
  }
}
</script>
