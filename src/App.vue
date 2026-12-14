<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import AppLogo from './AppLogo.vue'
import { DEFAULT_SPEED, LAST, SPEEDS, SPEED_DIGITS, isLight, parseHex, toHex, toRgb } from './colors'
import { type Mode, orders } from './order'
import { playCopySound } from './sound'

const PHRASES = ['Copied!', 'Got it!', 'Nice pick!', 'All yours!', 'Paste away!', 'Good eye!', 'Snagged!', 'One in 16M!']
const SHOUT_MS = 1400

const color = ref(0)
const playing = ref(false)
const reversed = ref(false)
// count: hex order. fade: black to white by brightness. wander: a Hilbert curve.
const mode = ref<Mode>('count')
const speed = ref(DEFAULT_SPEED)
const customStart = ref<number | null>(null)

// ───── remembering where you were ─────
const STORE = 'tacolors'
const whole = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
    if (!saved) return
    if (whole(saved.color, LAST)) color.value = saved.color
    if (whole(saved.rate, 10 ** SPEED_DIGITS - 1) && saved.rate >= 1) speed.value = saved.rate
    if (whole(saved.start, LAST)) customStart.value = saved.start
    reversed.value = saved.reversed === true
    if (saved.mode === 'fade' || saved.mode === 'wander') mode.value = saved.mode
  } catch {
    // nothing saved, or storage is off
  }
}

let lastSaved = ''
function save() {
  // while a color is being typed, keep the one from before
  const state = JSON.stringify({ color: editing.value ? before.color : color.value, rate: speed.value, start: customStart.value, reversed: reversed.value, mode: mode.value })
  if (state === lastSaved) return
  lastSaved = state
  try {
    localStorage.setItem(STORE, state)
  } catch {
    // storage is full or off
  }
}

const hex = computed(() => toHex(color.value))
const rgb = computed(() => toRgb(color.value))
const light = computed(() => isLight(color.value))

// ───── counting ─────
// the two ends of the chosen order; not always black and white
const firstColor = () => orders[mode.value].colorAt(reversed.value ? LAST : 0)
const lastColor = () => orders[mode.value].colorAt(reversed.value ? 0 : LAST)

let frame = 0
let lastTime = 0
let owed = 0

function tick(now: number) {
  frame = requestAnimationFrame(tick)
  // a hidden tab stops the frames; do not jump ahead when it comes back
  const elapsed = Math.min(now - lastTime, 250)
  lastTime = now
  if (!playing.value) return
  owed += (elapsed * speed.value) / 1000
  const steps = Math.floor(owed)
  if (!steps) return
  owed -= steps
  const order = orders[mode.value]
  const next = order.positionOf(color.value) + (reversed.value ? -steps : steps)
  color.value = order.colorAt(Math.min(LAST, Math.max(0, next)))
  if (color.value === lastColor()) playing.value = false
}

function togglePlay() {
  if (!playing.value && color.value === lastColor()) color.value = firstColor()
  owed = 0
  playing.value = !playing.value
}

function replay() {
  color.value = customStart.value ?? firstColor()
  owed = 0
}

/** Jumps to any of the 16,777,216 colors; counting carries on from there. */
function randomize() {
  let next = color.value
  while (next === color.value) next = Math.floor(Math.random() * (LAST + 1))
  color.value = next
  owed = 0
}

/** Up to 30 the buttons move between stops (1, 2, 5, 10, 20, 30); past 30 they move by 10. */
function changeSpeed(by: number) {
  const top = SPEEDS[SPEEDS.length - 1]
  let next: number | undefined
  if (by > 0) next = speed.value < top ? SPEEDS.find((stop) => stop > speed.value) : speed.value + 10
  else next = speed.value > top ? Math.max(top, speed.value - 10) : [...SPEEDS].reverse().find((stop) => stop < speed.value)
  if (next) speed.value = Math.min(next, 10 ** SPEED_DIGITS - 1)
}

// typing a speed: any whole number, with no upper stop
const speedField = ref<HTMLInputElement | null>(null)
const speedDraft = ref<string | null>(null)
let speedLeftAt = 0

function onSpeedType(event: Event) {
  const input = event.target as HTMLInputElement
  speedDraft.value = input.value.replace(/\D/g, '').slice(0, SPEED_DIGITS)
  input.value = speedDraft.value
}

function commitSpeed() {
  const typed = parseInt(speedDraft.value ?? '', 10)
  if (typed >= 1) speed.value = typed
  speedDraft.value = null
  speedLeftAt = performance.now()
}

function cancelSpeed() {
  speedDraft.value = null
  speedField.value?.blur()
}

// ───── copying ─────
const shout = ref<{ phrase: string; code: string } | null>(null)
let shoutTimer = 0
let lastPhrase = ''

async function copy(code: string) {
  // before any waiting: phones only allow sound started straight from the tap
  playCopySound()
  try {
    await navigator.clipboard.writeText(code)
  } catch {
    const area = document.createElement('textarea')
    area.value = code
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
  let phrase = lastPhrase
  while (phrase === lastPhrase) phrase = PHRASES[Math.floor(Math.random() * PHRASES.length)]
  lastPhrase = phrase
  shout.value = { phrase, code }
  clearTimeout(shoutTimer)
  shoutTimer = window.setTimeout(() => (shout.value = null), SHOUT_MS)
}

// ───── starting from a typed color ─────
const editing = ref(false)
const draft = ref('')
const field = ref<HTMLInputElement | null>(null)
let before = { color: 0, playing: false }

async function startEditing() {
  before = { color: color.value, playing: playing.value }
  playing.value = false
  draft.value = ''
  editing.value = true
  await nextTick()
  field.value?.focus()
}

function onType(event: Event) {
  const input = event.target as HTMLInputElement
  draft.value = input.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6).toUpperCase()
  input.value = draft.value
  const typed = parseHex(draft.value)
  if (typed !== null) color.value = typed
}

function confirmEditing(play = true) {
  const typed = parseHex(draft.value)
  if (typed === null) {
    field.value?.focus()
    return
  }
  color.value = typed
  customStart.value = typed
  editing.value = false
  owed = 0
  playing.value = play && typed !== lastColor()
}

function cancelEditing() {
  color.value = before.color
  playing.value = before.playing
  editing.value = false
}

/** Leaving the field: keep the color if it is a whole one, otherwise go back. */
function leaveEditing(play = true) {
  if (!editing.value) return
  if (parseHex(draft.value) === null) cancelEditing()
  else confirmEditing(play)
}

// ───── the whole screen is the copy button ─────
function onScreenClick() {
  // the click that only closed the speed field should not copy
  if (performance.now() - speedLeftAt < 300) return
  if (editing.value) leaveEditing()
  else void copy(hex.value)
}

function onKey(event: KeyboardEvent) {
  if (editing.value) return
  if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement) && !(event.target instanceof HTMLInputElement)) {
    event.preventDefault()
    togglePlay()
  }
}

let saver = 0

onMounted(() => {
  restore()
  saver = window.setInterval(save, 1000)
  window.addEventListener('pagehide', save)
  lastTime = performance.now()
  frame = requestAnimationFrame(tick)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  clearInterval(saver)
  window.removeEventListener('pagehide', save)
  save()
  clearTimeout(shoutTimer)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <main class="screen" :class="light ? 'on-light' : 'on-dark'" :style="{ backgroundColor: hex }" @click="onScreenClick">
    <AppLogo />

    <div class="modes" role="group" aria-label="Order of the colors" @click.stop>
      <button type="button" :class="{ on: mode === 'count' }" :aria-pressed="mode === 'count'" title="Count: in hex order, #000000, #000001, #000002…" @click="mode = 'count'">Count</button>
      <button type="button" :class="{ on: mode === 'fade' }" :aria-pressed="mode === 'fade'" title="Fade: smoothly from black to white" @click="mode = 'fade'">Fade</button>
      <button type="button" :class="{ on: mode === 'wander' }" :aria-pressed="mode === 'wander'" title="Wander: one tiny step at a time through neighboring colors" @click="mode = 'wander'">Wander</button>
    </div>

    <section v-if="shout" class="shout" aria-live="polite">
      <p class="phrase">{{ shout.phrase }}</p>
      <p class="code">{{ shout.code }}</p>
    </section>

    <section v-else-if="editing" class="codes" @click.stop="field?.focus()">
      <label class="label" for="start-color">Type a color to start from</label>
      <div class="input">
        <span class="hex ghost" aria-hidden="true">#000000</span>
        <span class="typed"><span class="hex">#{{ draft }}</span><span class="caret" /></span>
        <input
          id="start-color"
          ref="field"
          class="field"
          type="text"
          maxlength="7"
          autocomplete="off"
          autocapitalize="characters"
          autocorrect="off"
          spellcheck="false"
          :value="draft"
          @input="onType"
          @keydown.enter.prevent="confirmEditing()"
          @keydown.esc.prevent="cancelEditing"
        />
      </div>
      <p class="rgb">{{ rgb }}</p>
      <button class="link" type="button" @click.stop="confirmEditing()">
        <AppIcon name="check" :size="16" :stroke="1" />
        <span>Start here</span>
      </button>
    </section>

    <section v-else class="codes">
      <p class="label"><span class="for-mouse">Click to copy</span><span class="for-touch">Tap to copy</span></p>
      <button class="hex" type="button" :aria-label="`Copy ${hex}`" @click.stop="copy(hex)">{{ hex }}</button>
      <button class="rgb" type="button" :aria-label="`Copy ${rgb}`" @click.stop="copy(rgb)">{{ rgb }}</button>
      <div class="links">
        <button class="link" type="button" @click.stop="startEditing">
          <AppIcon name="pencil" :size="16" :stroke="1" />
          <span>Start from a color</span>
        </button>
        <button class="link" type="button" @click.stop="randomize">
          <AppIcon name="shuffle" :size="16" :stroke="1" />
          <span>Random color</span>
        </button>
      </div>
    </section>

    <section class="actions" @click.capture="leaveEditing(false)" @click.stop>
      <button class="play" type="button" :aria-label="playing ? 'Pause' : 'Play'" @click="togglePlay">
        <AppIcon :name="playing ? 'pause' : 'play'" :size="72" :stroke="2" />
      </button>
      <div class="rest">
        <div class="speed">
          <button type="button" aria-label="Slower" :disabled="speed <= 1" @click="changeSpeed(-1)">
            <AppIcon name="minus" :size="24" :stroke="1" />
          </button>
          <label class="value" :class="{ long: (speedDraft ?? String(speed)).length > 4 }">
            <input
              ref="speedField"
              type="text"
              inputmode="numeric"
              :maxlength="SPEED_DIGITS"
              autocomplete="off"
              aria-label="Colors per second"
              :value="speedDraft ?? speed"
              :style="{ width: `${Math.max(1, (speedDraft ?? String(speed)).length)}ch` }"
              @focus="speedDraft = String(speed)"
              @input="onSpeedType"
              @blur="commitSpeed"
              @keydown.enter.prevent="speedField?.blur()"
              @keydown.esc.prevent="cancelSpeed"
            /><span>/s</span>
          </label>
          <button type="button" aria-label="Faster" @click="changeSpeed(1)">
            <AppIcon name="plus" :size="24" :stroke="1" />
          </button>
        </div>
        <div class="buttons">
          <button class="control" type="button" aria-label="Start over" @click="replay">
            <AppIcon name="replay" :size="24" :stroke="1" />
            <span class="hint">Start over</span>
          </button>
          <button class="control" :class="{ on: reversed }" type="button" :aria-pressed="reversed" aria-label="Count backwards" @click="reversed = !reversed">
            <AppIcon name="reverse" :size="24" :stroke="1" />
            <span class="hint">{{ reversed ? 'Count forwards' : 'Count backwards' }}</span>
          </button>
        </div>
      </div>
    </section>
  </main>
</template>
