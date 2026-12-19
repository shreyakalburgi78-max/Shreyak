const K = 'inkdigi-history'
export const getHistory = () => { try { return JSON.parse(localStorage.getItem(K)) || [] } catch { return [] } }
export function addHistory(text) {
  const h = [{ id: Date.now(), text, date: new Date().toLocaleString() }, ...getHistory()].slice(0, 10)
  localStorage.setItem(K, JSON.stringify(h)); return h
}
export function clearHistory() { localStorage.removeItem(K) }
