<template>
   <el-text>台灯：</el-text>
    <!-- eWeLink 云控设备，暂未接入本地控制，占位展示 -->
    <el-switch
    v-model="sw01State"
    size="large"
    disabled
    style="--el-switch-on-color: #13ce66; --el-switch-off-color: #ff4949"
  />
  <el-text class="mx-1" size="small" type="info">（eWeLink 云控，暂未接入）</el-text>
</template>


<script>
import req from "@/comm/request";
import { onMounted, ref } from 'vue';

export default {
  setup() {
    const sw01State = ref(false)
    return {sw01State}
  }
};
</script>
