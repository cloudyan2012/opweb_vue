<template>
    <el-card style="min-width: min(340px, calc(100vw - 32px)); max-width: 100%; min-height: 130px;" shadow="always">
      <template #header>
        <div class="card-header">
       <el-text class="mx-1" size="large">{{ title }}</el-text>
        </div>
      </template>
      <slot></slot>
    </el-card>
</template>

<script>
export default {
  props: {
    title: {
      type: String,
      required: true
    }
  }
}
</script>

<style>
.el-card__header{
  background-color:rgb(243.9, 244.2, 244.8);
  padding: 10px;
}
</style>