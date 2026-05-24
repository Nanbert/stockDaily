export interface Discipline {
  id: string
  content: string
  enabled: boolean
}

const STORAGE_KEY = 'cultivation_rules'

// 从 disciplines.json 读取初始种子数据
import seedDisciplines from '@/data/disciplines.json'

function load(): Discipline[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw) as Discipline[]
  } catch {
    // malformed data, fall through to seed
  }

  // 首次加载，用种子数据初始化
  const seeded = (seedDisciplines as Discipline[]).map(d => ({ ...d }))
  save(seeded)
  return seeded
}

function save(rules: Discipline[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rules))
}

function nextId(rules: Discipline[]): string {
  const max = rules.reduce((m, r) => {
    const n = parseInt(r.id.replace('rule_', ''), 10)
    return isNaN(n) || n > m ? n : m
  }, 0)
  return `rule_${max + 1}`
}

export const disciplineStorage = {
  getAll(): Discipline[] {
    return load()
  },

  add(content: string): Discipline[] {
    const rules = load()
    const newRule: Discipline = { id: nextId(rules), content, enabled: true }
    rules.push(newRule)
    save(rules)
    return rules
  },

  remove(id: string): Discipline[] {
    const rules = load().filter(r => r.id !== id)
    save(rules)
    return rules
  },

  toggle(id: string): Discipline[] {
    const rules = load().map(r =>
      r.id === id ? { ...r, enabled: !r.enabled } : r
    )
    save(rules)
    return rules
  },

  reset(): Discipline[] {
    const rules = (seedDisciplines as Discipline[]).map(d => ({ ...d }))
    save(rules)
    return rules
  },
}
