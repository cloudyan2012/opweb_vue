<template>
  <div class="smart-cards">
    <Card v-for="card in cards" :key="card.id" :title="card.title" >
      <component :is="card.name"></component>
    </Card>
    <Card title="我的电站">
      <mystation></mystation>
    </Card>
  </div>
  <div v-if="Msg">{{ Msg }}</div>
</template>

<script>
import oprouter from "@/components/OpRouter.vue";
import onlinedev from "@/components/OnlineDev.vue";
import charttv from "@/components/ChartTv.vue";
import myprint from "@/components/MyPrint.vue";
import mysensor from "@/components/MySensor.vue";
import myswitch from "@/components/MySwitch.vue";
import mystation from "@/components/MyStation.vue";
import Card from '@/components/Card.vue';
import req from '../comm/request';
import { onMounted, ref } from "vue";
export default {
  components: {
    Card,
    oprouter,
    onlinedev,
    charttv,
    myprint,
    mysensor,
    myswitch,
    mystation
  },
  setup() {
    const cards = ref([]);
    const Msg = ref("");
    const getCards = async () => {
  try {
    const res = await req.get("/cards");
    cards.value = res.data;
  } catch (error) {
    Msg.value = error;
  }
};

onMounted(getCards);
return {cards,Msg};
  }
  }
</script>

<style scoped>
.smart-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr));
  gap: 20px;
  align-items: start;
}

.smart-cards :deep(.el-card) {
  box-sizing: border-box;
  width: 100%;
  min-width: 0 !important;
}
</style>