<template>
  <svg class="gooey-definitions" aria-hidden="true" width="0" height="0">
    <defs>
      <filter id="gooey">
        <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="b" />
        <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 21 -9" />
      </filter>
    </defs>
  </svg>
</template>
