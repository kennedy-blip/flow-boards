<script setup>
import { computed, ref, watch } from 'vue'
import DrawerShell from './DrawerShell.vue'
import { useBoardStore } from '../stores/board.js'
import { useSettingsStore } from '../stores/settings.js'
import { useRoleStore } from '../stores/role.js'
import { createRule, runAutomations } from '../engines/automationMirror.js'

const props = defineProps({ modelValue: Boolean })
const emit = defineEmits(['update:modelValue', 'toast'])
const board = useBoardStore()
const settings = useSettingsStore()
const role = useRoleStore()
const editing = ref(false)
const tab = ref('rules')
const testCardId = ref('')
const testResult = ref(null)
const blankRule = () => createRule({
  name: 'When work enters Done', trigger: { type: 'card.moved', toListId: board.lists.find((list) => /done/i.test(list.title))?.id ?? '' },
  conditions: [], actions: [{ type: 'markComplete', completed: true }, { type: 'addLabel', label: 'shipped' }]
})
const draft = ref(blankRule())
const triggerTypes = [
  { value: 'card.created', label: 'Card is created' }, { value: 'card.moved', label: 'Card moves to a list' },
  { value: 'card.dueSoon', label: 'Card is due soon' }, { value: 'label.added', label: 'Label is added' },
  { value: 'checklist.completed', label: 'Checklist is completed' }
]
const actionTypes = [
  { value: 'move', label: 'Move card' }, { value: 'assign', label: 'Assign member' }, { value: 'setDue', label: 'Set due date' },
  { value: 'addLabel', label: 'Add label' }, { value: 'postComment', label: 'Post comment' }, { value: 'markComplete', label: 'Mark complete' }, { value: 'setPriority', label: 'Set priority' }
]
const conditionTypes = [{ value: 'member', label: 'Member is assigned' }, { value: 'label', label: 'Has label' }, { value: 'list', label: 'Is in list' }, { value: 'priority', label: 'Priority is' }, { value: 'dueWithinDays', label: 'Due within days' }]

watch(() => props.modelValue, (open) => { if (open && !board.activeRules.length) testCardId.value = board.boardCards[0]?.id ?? '' })
const startCreate = () => { if (!role.can('automations')) { emit('toast', 'Switch to Pro or Admin to author automations'); return } draft.value = blankRule(); editing.value = true; testResult.value = null }
const addAction = () => draft.value.actions.push({ type: 'move', listId: board.lists[0]?.id })
const addCondition = () => draft.value.conditions.push({ type: 'list', listId: board.lists[0]?.id })
const save = () => {
  if (!role.can('automations')) { emit('toast', 'Switch to Pro or Admin to author automations'); return }
  if (!draft.value.name.trim() || !draft.value.actions.length) { emit('toast', 'Give the rule a name and at least one action'); return }
  if (board.rules.some((rule) => rule.id === draft.value.id)) board.updateRule(draft.value.id, draft.value)
  else board.addRule(draft.value)
  editing.value = false
  emit('toast', 'Automation saved and armed')
}
const edit = (rule) => { draft.value = JSON.parse(JSON.stringify(rule)); editing.value = true; testResult.value = null }
const remove = (rule) => { board.deleteRule(rule.id); emit('toast', 'Automation removed') }
const test = () => {
  const card = board.cards.find((item) => item.id === testCardId.value) ?? board.boardCards[0]
  if (!card) { emit('toast', 'Create a card before testing a rule'); return }
  testResult.value = runAutomations([draft.value], { card, event: draft.value.trigger.type, now: new Date(), actor: 'Rule test' })
}
const suggestions = computed(() => {
  const doneList = board.lists.find((list) => /done/i.test(list.title))
  const items = []
  if (doneList && !board.rules.some((rule) => rule.trigger.type === 'card.moved' && rule.trigger.toListId === doneList.id && rule.actions.some((action) => action.type === 'markComplete'))) {
    items.push({ id: 'done', title: 'Close the loop automatically', description: `When a card moves to ${doneList.title}, mark it complete and add #shipped.`, rule: createRule({ name: 'Complete cards in Done', trigger: { type: 'card.moved', toListId: doneList.id }, actions: [{ type: 'markComplete', completed: true }, { type: 'addLabel', label: 'shipped' }] }) })
  }
  if (!board.rules.some((rule) => rule.trigger.type === 'card.dueSoon')) items.push({ id: 'due', title: 'Never miss a due date', description: 'Three days before a card is due, flag it #due-soon and post a reminder.', rule: createRule({ name: 'Due-soon safety net', trigger: { type: 'card.dueSoon', days: 3 }, actions: [{ type: 'addLabel', label: 'due-soon' }, { type: 'postComment', text: 'Due soon — please check progress and blockers.' }] }) })
  const moves = board.activities.filter((item) => /Moved .* to Doing/i.test(item.text)).length
  if (moves >= 3 && !board.rules.some((rule) => rule.name === 'Acknowledge work in progress')) items.push({ id: 'moves', title: 'Acknowledge work in progress', description: `You’ve moved work into Doing ${moves} times. Add #in-progress and a comment automatically.`, rule: createRule({ name: 'Acknowledge work in progress', trigger: { type: 'card.moved', toListId: board.lists.find((list) => /doing/i.test(list.title))?.id }, actions: [{ type: 'addLabel', label: 'in-progress' }, { type: 'postComment', text: 'Work started. Keep the board updated as you go.' }] }) })
  return items
})
const acceptSuggestion = (suggestion) => { if (!role.can('automations')) { emit('toast', 'Switch to Pro or Admin to add automations'); return } board.addRule(suggestion.rule); emit('toast', 'Suggested automation added') }
const actionSummary = (rule) => rule.actions.map((action) => actionTypes.find((type) => type.value === action.type)?.label ?? action.type).join(' · ')
</script>

<template>
  <DrawerShell :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" title="Automation studio" eyebrow="Triggers · conditions · actions" width="500px">
    <div class="automation-top"><div class="segmented-control"><button :class="{ active: tab === 'rules' }" @click="tab = 'rules'">Rules <span>{{ board.rules.length }}</span></button><button :class="{ active: tab === 'runs' }" @click="tab = 'runs'">Run log <span>{{ board.ruleRuns.length }}</span></button></div><button class="primary-button compact" @click="startCreate">＋ New rule</button></div>
    <div v-if="!role.can('automations')" class="permission-note">Automation authoring is part of the Manager role preview. Switch to Pro or Admin in the header; no payment is required.</div>

    <form v-if="editing" class="rule-builder" @submit.prevent="save">
      <div class="builder-heading"><div><span class="eyebrow">Rule builder</span><h3>Make repetitive work disappear</h3></div><button type="button" class="icon-button" @click="editing = false">✕</button></div>
      <label class="builder-label">Rule name<input v-model="draft.name" placeholder="e.g. Complete cards in Done" /></label>
      <div class="rule-flow">
        <section class="flow-step trigger"><span class="step-number">1</span><div class="step-content"><h4>When this happens</h4><select v-model="draft.trigger.type"><option v-for="item in triggerTypes" :key="item.value" :value="item.value">{{ item.label }}</option></select><div class="step-fields"><template v-if="draft.trigger.type === 'card.moved'"><label>Move to<select v-model="draft.trigger.toListId"><option value="">Any list</option><option v-for="list in board.lists" :key="list.id" :value="list.id">{{ list.title }}</option></select></label></template><template v-if="draft.trigger.type === 'label.added'"><label>Label<input v-model="draft.trigger.label" placeholder="urgent" /></label></template><template v-if="draft.trigger.type === 'card.dueSoon'"><label>Days before<input type="number" min="0" max="30" v-model.number="draft.trigger.days" /></label></template></div></div></section>
        <div class="flow-connector"><span>and</span></div>
        <section class="flow-step condition"><span class="step-number">2</span><div class="step-content"><h4>Only if <button type="button" class="text-button" @click="addCondition">＋ condition</button></h4><div v-if="!draft.conditions.length" class="optional-note">No conditions — run for every matching trigger.</div><div v-for="(condition, index) in draft.conditions" :key="index" class="condition-row"><select v-model="condition.type"><option v-for="item in conditionTypes" :key="item.value" :value="item.value">{{ item.label }}</option></select><input v-if="condition.type === 'member'" v-model="condition.memberId" placeholder="Member ID" /><select v-else-if="condition.type === 'list'" v-model="condition.listId"><option v-for="list in board.lists" :key="list.id" :value="list.id">{{ list.title }}</option></select><input v-else v-model="condition.value" :placeholder="condition.type === 'dueWithinDays' ? 'Days' : 'Value'" /><button type="button" class="quiet-button" @click="draft.conditions.splice(index, 1)">✕</button></div></div></section>
        <div class="flow-connector"><span>then</span></div>
        <section class="flow-step action"><span class="step-number">3</span><div class="step-content"><h4>Do this <button type="button" class="text-button" @click="addAction">＋ action</button></h4><div v-for="(action, index) in draft.actions" :key="index" class="action-row"><select v-model="action.type"><option v-for="item in actionTypes" :key="item.value" :value="item.value">{{ item.label }}</option></select><select v-if="action.type === 'move'" v-model="action.listId"><option v-for="list in board.lists" :key="list.id" :value="list.id">{{ list.title }}</option></select><select v-else-if="action.type === 'assign'" v-model="action.memberId"><option v-for="member in board.members" :key="member.id" :value="member.id">{{ member.name }}</option></select><select v-else-if="action.type === 'setPriority'" v-model="action.priority"><option>low</option><option>medium</option><option>high</option><option>urgent</option></select><input v-else-if="action.type === 'addLabel'" v-model="action.label" placeholder="Label name" /><input v-else-if="action.type === 'postComment'" v-model="action.text" placeholder="Comment text" /><input v-else-if="action.type === 'setDue'" v-model="action.date" type="date" /><label v-else-if="action.type === 'markComplete'" class="switch-row"><input type="checkbox" v-model="action.completed" /> Completed</label><button type="button" class="quiet-button" @click="draft.actions.splice(index, 1)">✕</button></div></div></section>
      </div>
      <div class="rule-test"><div><strong>Test on a real card</strong><small>Runs locally without changing your board.</small></div><select v-model="testCardId"><option v-for="card in board.boardCards" :key="card.id" :value="card.id">{{ card.title }}</option></select><button type="button" class="secondary-button compact" @click="test">▶ Run test</button></div>
      <div v-if="testResult" class="test-result" :class="{ failed: !testResult.changed }"><strong>{{ testResult.changed ? '✓ Rule fired successfully' : '○ Rule did not match this card' }}</strong><span v-if="testResult.changed">{{ testResult.card.title }} → {{ board.lists.find((list) => list.id === testResult.card.listId)?.title }}</span><span v-for="log in testResult.logs" :key="log.id">{{ log.actions.join(' · ') }}</span></div>
      <div class="builder-actions"><button type="button" class="text-button" @click="editing = false">Cancel</button><button class="primary-button" type="submit">Save automation</button></div>
    </form>

    <template v-else>
      <template v-if="tab === 'rules'">
        <div v-if="settings.settings.preset === 'guided' && suggestions.length" class="suggestions"><div class="suggestions-title"><span>✦</span><div><strong>Butler suggestions</strong><small>Patterns noticed in your board</small></div></div><div v-for="suggestion in suggestions" :key="suggestion.id" class="suggestion-card"><div><strong>{{ suggestion.title }}</strong><p>{{ suggestion.description }}</p></div><button class="secondary-button compact" @click="acceptSuggestion(suggestion)">Add rule</button></div></div>
        <div v-if="!board.rules.length" class="automation-empty"><span>ϟ</span><h3>Your board can run itself</h3><p>Create a rule or accept a guided suggestion. Every action is logged and reversible.</p><button class="primary-button compact" @click="startCreate">Create first rule</button></div>
        <div v-for="rule in board.rules" :key="rule.id" class="automation-card" :class="{ disabled: !rule.enabled }"><div class="automation-card-head"><span class="automation-bolt">ϟ</span><div><strong>{{ rule.name }}</strong><small>{{ triggerTypes.find((item) => item.value === rule.trigger.type)?.label }} · {{ actionSummary(rule) }}</small></div><label class="switch-row"><input type="checkbox" :checked="rule.enabled" @change="board.updateRule(rule.id, { enabled: $event.target.checked })" /><span>{{ rule.enabled ? 'Armed' : 'Paused' }}</span></label></div><div class="automation-card-foot"><span>{{ rule.runCount || 0 }} runs <span v-if="rule.lastRunAt">· last {{ new Date(rule.lastRunAt).toLocaleDateString() }}</span></span><div><button class="text-button" @click="edit(rule)">Edit</button><button class="quiet-button" @click="remove(rule)">Delete</button></div></div></div>
      </template>
      <template v-else><div v-if="!board.ruleRuns.length" class="empty-note">No automation runs yet. Fire a rule by moving, creating, labeling, or completing a card.</div><div v-for="run in board.ruleRuns" :key="run.id" class="run-log-item"><span class="run-status">✓</span><div><strong>{{ run.ruleName }}</strong><small>{{ run.actions.join(' · ') }} · {{ new Date(run.createdAt).toLocaleString() }}</small></div><span class="permission-pill">{{ run.status }}</span></div></template>
    </template>
  </DrawerShell>
</template>
