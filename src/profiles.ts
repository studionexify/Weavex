import { useSyncExternalStore } from 'react'
import { type Profile, readProfiles } from './engine/variants.ts'

/** Package profiles, kept on this device and with the account. shortcut: the newest list wins as a whole, merge by name if two devices ever edit at once. */
export interface Profiles { at: number; list: Profile[] }
export function read(text: unknown): Profiles { try { const x = JSON.parse(String(text)); return { at: Number(x.at) || 0, list: readProfiles(x.list) } } catch { return { at: 0, list: [] } } }

const KEY = 'weavex.profiles', listeners = new Set<() => void>()
let now = read((() => { try { return localStorage.getItem(KEY) } catch { return null } })())
export const profiles = () => now
export const onProfiles = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
function put(next: Profiles) { now = next; try { localStorage.setItem(KEY, JSON.stringify(now)) } catch { /* storage off or full */ } listeners.forEach(f => f()) }
/** Takes over profiles set on another device. */
export const adoptProfiles = (theirs: Profiles) => { if (theirs.at > now.at) put(theirs) }
/** A profile of the same name is replaced. */
export const keepProfile = (p: Profile) => put({ at: Date.now(), list: [...now.list.filter(x => x.name !== p.name), p].sort((a, b) => a.name.localeCompare(b.name)) })
export const dropProfile = (name: string) => put({ at: Date.now(), list: now.list.filter(x => x.name !== name) })
export const useProfiles = () => useSyncExternalStore(onProfiles, () => now).list
