<template>
  <el-space size="large" wrap style="align-items: start;">
    <Card v-for="card in cards" :key="card.id" :title="card.title" >
      <component :is="card.name"></component>
    </Card>
    <Card title="我的电站">
      <mystation></mystation>
    </Card>
</el-space>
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