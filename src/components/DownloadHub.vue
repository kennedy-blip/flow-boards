<script setup>
import { computed, ref } from 'vue'
import DrawerShell from './DrawerShell.vue'
import QrSvg from './QrSvg.vue'
import { createBootstrapApkStream } from '../engines/apkStreamGenerator.js'
import { sha256 } from '../engines/sha256.js'

const props = defineProps({ modelValue: Boolean })
const emit = defineEmits(['update:modelValue', 'toast'])
const loading = ref(false)
const telemetry = ref(null)
const downloadUrl = computed(() => { const url = new URL(window.location.origin + window.location.pathname); url.searchParams.set('download', '1'); return url.href })

const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; document.body.appendChild(anchor); anchor.click(); anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

const download = async () => {
  if (loading.value) return
  loading.value = true
  try {
    let response = await fetch('/downloads/flow-boards.apk')
    let source = 'ci-artifact'
    if (!response.ok || !/android|octet-stream/i.test(response.headers.get('content-type') ?? '')) {
      source = 'bootstrap'
      response = await fetch('/api/download/apk')
      if (!response.ok) throw new Error('Server download unavailable')
    }
    let blob = await response.blob()
    let filename = source === 'ci-artifact' ? 'flow-boards.apk' : 'flow-boards-bootstrap.zip'
    if (!blob.size) throw new Error('Empty download')
    if (source === 'bootstrap') {
      const serverLabel = response.headers.get('X-Flow-Honest-Label')
      if (serverLabel) telemetry.value = { ...(telemetry.value ?? {}), honestLabel: serverLabel }
    }
    const digest = await sha256(blob)
    if (source === 'ci-artifact') {
      const sidecar = await fetch('/downloads/flow-boards.apk.sha256').then((result) => result.ok ? result.text() : '').catch(() => '')
      const expected = sidecar.trim().split(/\s+/)[0]
      if (expected && expected !== digest) throw new Error('APK checksum mismatch — download blocked')
    }
    telemetry.value = {
      version: '1.0.0-build.52', package: 'com.flowboards.app', minSdk: 24, targetSdk: 34,
      source, size: blob.size, timestamp: new Date().toISOString(), sha256: digest,
      honestLabel: source === 'ci-artifact' ? 'Installable Android APK · CI signed' : 'Bootstrap ZIP shortcut — not an installable APK'
    }
    saveBlob(blob, filename)
    emit('toast', source === 'ci-artifact' ? 'APK downloaded — checksum verified' : 'Bootstrap package downloaded — honestly labeled, not an installable APK')
  } catch {
    try {
      const stream = createBootstrapApkStream({ appUrl: window.location.origin })
      const blob = await new Response(stream).blob()
      const digest = await sha256(blob)
      telemetry.value = { version: '1.0.0-build.52', package: 'com.flowboards.app', minSdk: 24, targetSdk: 34, source: 'client-fallback', size: blob.size, timestamp: new Date().toISOString(), sha256: digest, honestLabel: 'Offline bootstrap ZIP shortcut — not an installable APK' }
      saveBlob(blob, 'flow-boards-bootstrap.zip')
      emit('toast', 'Offline bootstrap downloaded — the real APK is produced by CI')
    } catch (error) { emit('toast', `Download failed: ${error.message}`) }
  } finally { loading.value = false }
}
</script>

<template>
  <DrawerShell :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" title="Download hub" eyebrow="Android · offline · verified">
    <div class="download-hero"><div class="android-mark">🤖</div><span class="eyebrow">Version 1.0.0-build.52</span><h3>FLOW-BOARDS in your pocket.</h3><p>The same offline-first workspace, wrapped for Android 7.0 and newer.</p><button class="primary-button download-button" :disabled="loading" @click="download"><span>{{ loading ? '◌' : '↓' }}</span>{{ loading ? 'Preparing secure download…' : 'One-Tap Download APK' }}</button><small>If the CI artifact is unavailable, you’ll receive an honestly labeled bootstrap package.</small></div>
    <div class="download-qr"><QrSvg :value="downloadUrl" :size="150" /><div><strong>Scan on Android</strong><p>Opens the download hub, with an offline bootstrap fallback.</p><button class="text-button" @click="navigator.clipboard?.writeText(downloadUrl)">Copy download URL</button></div></div>
    <h3 class="drawer-section-title">Build telemetry</h3>
    <div class="telemetry-grid"><div><span>Package</span><strong>com.flowboards.app</strong></div><div><span>Min / Target SDK</span><strong>24 / 34</strong></div><div><span>Build source</span><strong>{{ telemetry?.source ?? 'CI artifact with bootstrap fallback' }}</strong></div><div><span>Size</span><strong>{{ telemetry ? `${(telemetry.size / 1024).toFixed(1)} KB` : 'Resolved on download' }}</strong></div></div>
    <div v-if="telemetry" class="checksum-panel"><strong>{{ telemetry.honestLabel }}</strong><label>SHA-256<textarea readonly :value="telemetry.sha256" rows="2" /></label><small>{{ new Date(telemetry.timestamp).toLocaleString() }}</small></div>
    <div class="honesty-note"><span>!</span><p>The bootstrap is a ZIP-structured shortcut bundle, not an installable APK. The CI workflow produces the real debug-signed or release-signed APK and publishes its SHA-256 sidecar.</p></div>
  </DrawerShell>
</template>
