import { useEffect, useState } from 'react';

// Only screen names belong in the URL. Never persist credentials, drafts or device identifiers.
const guards = new Set();
export function guardDraft(owner) {
  guards.add(owner);
  return () => guards.delete(owner);
}
export const canLeave = () => !guards.size || window.confirm('Discard your unsaved changes?');
const screens = ['settings', 'monitoring', 'domains', 'watch', 'discovery'];
const read = () => {
  const raw = location.hash.slice(1);
  const [screen, section, from, previous] = raw.split('/');
  if (!screens.includes(screen) || !/^[a-z0-9/-]{1,100}$/.test(raw)) return {};
  return { screen, section, from: screens.includes(from) ? from : undefined, previous };
};
function write(path, replace = false) {
  const url = location.pathname + location.search + (path ? '#' + path : '');
  if (location.hash === (path ? '#' + path : '')) return;
  window.history[replace ? 'replaceState' : 'pushState']({ ipWorkspace: true }, '', url);
  window.dispatchEvent(new Event('workspacechange'));
}
export function rememberSection(section) {
  const { screen, from, previous } = read();
  if (screen)
    write(
      [screen, String(section), from, previous].filter(Boolean).join('/').replace(/\/$/, ''),
      !read().section,
    );
}
export function useWorkspaceRoute() {
  const [route, set] = useState(read);
  const [serial, bump] = useState(0);
  function apply() {
    set(read());
    bump((n) => n + 1);
  }
  useEffect(() => {
    let current = location.hash;
    function pop() {
      if (!canLeave()) {
        window.history.pushState({ ipWorkspace: true }, '', location.pathname + location.search + current);
        return;
      }
      current = location.hash;
      apply();
    }
    function track() {
      current = location.hash;
    }
    window.addEventListener('popstate', pop);
    window.addEventListener('workspacechange', track);
    return () => {
      window.removeEventListener('popstate', pop);
      window.removeEventListener('workspacechange', track);
    };
  }, []);
  function open(screen, section, returnTo = false) {
    const current = read();
    write(
      [screen, section, returnTo && current.screen, returnTo && current.section].filter(Boolean).join('/'),
    );
    apply();
  }
  function back() {
    open(route.from, route.previous);
  }
  return { route, serial, open, back };
}
