<template>
  <div v-if="tvData" ref="chartDom" style="width: auto;height:80px;"></div>
  <!-- 无数据/获取失败都用固定高度的灰色 “-” 占位，不显示红字，避免撑开卡片 -->
  <div v-else class="tv-placeholder">-</div>
</template>


<script>
import echarts from '@/comm/echarts';
import req from "@/comm/request";
import { onMounted, onBeforeUnmount, ref } from 'vue';

export default {
  name: 'ChartTv',
  setup() {
    const chartDom = ref(null);
    const tvData = ref(true);
    let chartInstance = null;

    const getData = async () => {
      const res = await req.get("/logtv");
      return res.data;
    };

    const drawChart = (data) => {
      chartInstance = echarts.init(chartDom.value);
      const xAxisData = data.map(item => item.time);
      const seriesData = data.map(item => item.stat);
      const option = {
        tooltip: {},
        grid: {
        left: '12%',
        right: '1%'       
       },
        xAxis: {
          type: 'category',
          data: xAxisData
        },
        yAxis: {
  type: 'value',
  interval: 1,
  max: 1,
  min: 0,
  axisLabel: {
    formatter: function (value) {
      return value === 1 ? '开机' : (value === 0 ? '关机' : value);
    }
  }
},

        series: [{
          name: '开机状态',
          type: 'line',
          data: seriesData,
          step: 'end', // 采用阶梯图样式,
          itemStyle: {
            color: 'red' // 修改圆点颜色为红色
         },
         areaStyle: {
            color: 'green',
            opacity: 0.2
         },
         lineStyle: {
            width: 1,
            color: 'green'
         },
        }]
      };

      chartInstance.setOption(option);
    };

    onMounted(async () => {
      try {
        const data = await getData();
        if (!data) {
          tvData.value = false;
        } else {
          drawChart(data);
        }
      } catch (error) {
        // 失败静默降级为 “-” 占位，只留控制台日志
        console.error('获取开机记录失败:', error);
        tvData.value = false;
      }
    });

    onBeforeUnmount(() => {
      if (chartInstance) {
        chartInstance.dispose();
        chartInstance = null;
      }
    });

    return {
      chartDom, tvData
    };
  },
};

</script>

<style scoped>
.tv-placeholder {
  display: flex;
  height: 80px;
  align-items: center;
  justify-content: center;
  color: #909399;
  font-size: 14px;
}
</style>
