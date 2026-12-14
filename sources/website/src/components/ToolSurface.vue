<script setup>
import { onMounted } from 'vue';
import { activateRemotePage } from '../runtime/backend-view.js';

const { library = false, component = false, widget = false } = defineProps({
  library: Boolean,
  component: Boolean,
  widget: Boolean,
});

onMounted(async () => {
  if (await activateRemotePage()) return;
  if (component) import('../runtime/resource-tools.js');
  if (library) import('../runtime/library.js');
  if (widget) import('../runtime/native-tools.js');
});
</script>

<template>
  <div class="tool-surface"><slot /></div>
</template>
