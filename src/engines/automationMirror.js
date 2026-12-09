const TRIGGERS = new Set(['card.created', 'card.moved', 'card.dueSoon', 'label.added', 'checklist.completed'])
const CONDITIONS = new Set(['member', 'label', 'list', 'priority', 'dueWithinDays'])
const clone = (value) => JSON.parse(JSON.stringify(value))
const ACTIONS = new Set(['move', 'assign', 'setDue', 'addLabel', 'postComment', 'markComplete', 'setPriority'])

const includes = (value, expected) => Array.isArray(value) ? value.includes(expected) : value === expected
const addDays = (date, amount) => {
  const result = new Date(date)
  result.setUTCDate(result.getUTCDate() + amount)
  return result.toISOString()
}

export function createRule(input = {}) {
  return {
    id: input.id ?? crypto.randomUUID(),
    name: input.name ?? 'Untitled rule',
    enabled: input.enabled ?? true,
    trigger: input.trigger ?? { type: 'card.moved', toListId: null },
    conditions: input.conditions ?? [],
    actions: input.actions ?? [],
    runCount: input.runCount ?? 0,
    lastRunAt: input.lastRunAt ?? null
  }
}

function conditionMatches(condition, context) {
  const card = context.card
  switch (condition.type) {
    case 'member': return includes(card.members ?? [], condition.memberId ?? condition.value)
    case 'label': return includes(card.labels ?? [], condition.label ?? condition.value)
    case 'list': return card.listId === (condition.listId ?? condition.value)
    case 'priority': return card.priority === (condition.priority ?? condition.value)
    case 'dueWithinDays': {
      if (!card.dueDate) return false
      const delta = (new Date(card.dueDate).getTime() - new Date(context.now ?? new Date()).getTime()) / 86_400_000
      return delta >= -1 && delta <= Number(condition.days ?? 3)
    }
    default: return false
  }
}

function triggerMatches(trigger, context) {
  const card = context.card
  switch (trigger.type) {
    case 'card.created': return context.event === 'card.created'
    case 'card.moved': return context.event === 'card.moved' && (!trigger.toListId || card.listId === trigger.toListId)
    case 'label.added': return context.event === 'label.added' && (!trigger.label || includes(card.labels ?? [], trigger.label))
    case 'checklist.completed': return context.event === 'checklist.completed' && (!trigger.checklistId || context.checklistId === trigger.checklistId)
    case 'card.dueSoon': {
      if (!card.dueDate || context.event !== 'card.dueSoon') return false
      const days = (new Date(card.dueDate).getTime() - new Date(context.now ?? new Date()).getTime()) / 86_400_000
      return days >= -1 && days <= Number(trigger.days ?? 3)
    }
    default: return false
  }
}

function applyAction(action, card, context) {
  const next = clone(card)
  switch (action.type) {
    case 'move': next.listId = action.listId ?? action.value; break
    case 'assign': next.members = [...new Set([...(next.members ?? []), action.memberId ?? action.value])]; break
    case 'setDue': next.dueDate = action.date ?? action.value ?? addDays(context.now ?? new Date(), Number(action.inDays ?? 1)); break
    case 'addLabel': next.labels = [...new Set([...(next.labels ?? []), action.label ?? action.value])]; break
    case 'postComment': next.comments = [...(next.comments ?? []), {
      id: action.commentId ?? crypto.randomUUID(), author: action.author ?? context.actor ?? 'Automation',
      text: action.text ?? action.value ?? '', createdAt: (context.now ?? new Date()).toISOString()
    }]; break
    case 'markComplete': next.completed = action.completed ?? true; break
    case 'setPriority': next.priority = action.priority ?? action.value; break
    default: break
  }
  next.updatedAt = (context.now ?? new Date()).toISOString()
  return next
}

export function evaluateRule(rule, context) {
  if (!rule.enabled) return { card: context.card, fired: false, log: null }
  if (!triggerMatches(rule.trigger ?? {}, context)) return { card: context.card, fired: false, log: null }
  if (!(rule.conditions ?? []).every((condition) => conditionMatches(condition, context))) return { card: context.card, fired: false, log: null }
  let card = clone(context.card)
  for (const action of rule.actions ?? []) card = applyAction(action, card, context)
  return {
    card,
    fired: true,
    log: {
      id: crypto.randomUUID(), ruleId: rule.id, ruleName: rule.name,
      cardId: card.id, status: 'success', createdAt: (context.now ?? new Date()).toISOString(),
      actions: (rule.actions ?? []).map((action) => action.type)
    }
  }
}

export function runAutomations(rules, context) {
  let card = clone(context.card)
  const logs = []
  const firedRuleIds = []
  for (const rule of rules) {
    const result = evaluateRule(rule, { ...context, card })
    card = result.card
    if (result.fired) {
      logs.push(result.log)
      firedRuleIds.push(rule.id)
    }
  }
  return { card, logs, firedRuleIds, changed: JSON.stringify(card) !== JSON.stringify(context.card) }
}

export const automationContract = { TRIGGERS, CONDITIONS, ACTIONS }
