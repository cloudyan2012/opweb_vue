<template>
  <el-table :data="reversedTableData" stripe height="240">
    <el-table-column prop="comment" label="Date" />
    <el-table-column prop="chinese" label="语文" />
    <el-table-column prop="mathematics" label="数学" />
    <el-table-column prop="english" label="英语" />
    <el-table-column prop="totalScore" label="总分" />
  </el-table>
</template>

<script>
import { toRefs, computed } from 'vue';

export default {
  props: {
    tableData: { type: Array, required: true }
  },
  setup(props) {
    const { tableData } = toRefs(props);
    const reversedTableData = computed(() => {
      return [...tableData.value].map(item => {
        return {
          ...item,
          totalScore: item.chinese + item.mathematics + item.english
        };
      }).reverse();
    });
    return {
      reversedTableData
    };
  },
};
</script>
