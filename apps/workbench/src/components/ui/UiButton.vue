<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import Icon, { type IconName } from './Icon.vue';

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
    size?: 'sm' | 'md' | 'lg';
    /** A route: renders a RouterLink. */
    to?: RouteLocationRaw;
    /** A URL: renders an <a>. */
    href?: string;
    /** Render as a <label> (wrapping a hidden file input). */
    label?: boolean;
    icon?: IconName;
    iconRight?: IconName;
    type?: 'button' | 'submit';
    disabled?: boolean;
    pressed?: boolean;
    block?: boolean;
  }>(),
  { variant: 'secondary', size: 'md', type: 'button', pressed: undefined },
);

const tag = computed(() => (props.to ? RouterLink : props.href ? 'a' : props.label ? 'label' : 'button'));
const attrs = computed(() => {
  if (props.to) return { to: props.to };
  if (props.href) return { href: props.href };
  if (props.label) return {};
  return { type: props.type, disabled: props.disabled, 'aria-pressed': props.pressed ?? undefined };
});
const iconSize = computed(() => (props.size === 'sm' ? 14 : props.size === 'lg' ? 18 : 16));
</script>

<template>
  <component :is="tag" v-bind="attrs" class="btn" :class="[variant, size, { block, pressed }]">
    <Icon v-if="icon" :name="icon" :size="iconSize" />
    <slot />
    <Icon v-if="iconRight" :name="iconRight" :size="iconSize" class="right" />
  </component>
</template>

<style scoped>
.btn {
  --h: 36px;
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  min-height: var(--h); max-width: 100%; padding: 6px 14px; border-radius: var(--radius-sm);
  font: inherit; font-size: 14px; font-weight: 600; line-height: 1.4; text-align: center;
  border: 1px solid transparent; cursor: pointer; user-select: none;
  transition: transform var(--press), background-color var(--press), border-color var(--press), color var(--press);
}

.btn:disabled {
  color: var(--text-3); background: var(--surface-2); border-color: var(--border);
  box-shadow: none; cursor: not-allowed;
}
.sm { --h: 33px; padding: 5px 11px; font-size: 13px; gap: 6px; }
.lg { --h: 46px; padding: 9px 20px; font-size: 15px; border-radius: 10px; }
.block { width: 100%; }

.primary { background: var(--brand); color: var(--on-brand); box-shadow: inset 0 1px #ffffff30, 0 4px 12px -5px color-mix(in srgb, var(--brand) 65%, transparent); }
.primary:hover:not(:disabled) { background: var(--brand-hover); }
.secondary { background: var(--surface); color: var(--text); border-color: var(--border-strong); box-shadow: var(--shadow-sm); }
.secondary:hover:not(:disabled) { background: var(--bg-soft); border-color: var(--brand-line); color: var(--brand-text); }
.ghost { background: transparent; color: var(--text-2); }
.ghost:hover:not(:disabled) { background: var(--surface-2); color: var(--text); }
.soft { background: var(--surface-2); color: var(--text); border-color: var(--border); }
.soft:hover:not(:disabled) { background: var(--surface-3); }
.danger { background: transparent; color: var(--text-2); border-color: var(--border); }
.danger:hover:not(:disabled) { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 45%, transparent); background: color-mix(in srgb, var(--danger) 7%, transparent); }
.pressed, .pressed:hover { background: var(--brand-soft) !important; color: var(--brand-text) !important; border-color: var(--brand-line) !important; }
.right { margin-left: -1px; transition: transform var(--press); }
@media (prefers-reduced-motion: no-preference) {
  .btn:active:not(:disabled) { transform: scale(.98); }
}
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .btn:hover .right { transform: translateX(2px); }
}
</style>
