// Each WebView owns its own WebGL renderer. Commit a selection only after its first frame.
window.createMobileAvatar = function (pet, bridge) {
  const loaded = new Set();
  let revision = 0, cancel = null, current = '';

  function show(id, pack) {
    return new Promise((resolve, reject) => {
      const wasSuspended = Boolean(pet.suspended);
      let settled = false, woke = false;
      function finish(ok, error) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        pet.removeEventListener('load', ready);
        pet.removeEventListener('avatar-fallback', ready);
        cancel = null;
        if (woke) {
          window.dispatchEvent(new Event('pet-page'));
          const doc = document.documentElement;
          if (!pet.suspended && (doc.classList.contains('atlas-visible') || doc.classList.contains('journal-open') || doc.classList.contains('studio-open') || document.hidden)) {
            pet.setSuspended?.(true);
          }
        }
        if (error) reject(error);
        else resolve(ok);
      }
      function ready() {
        if (pet.rigName === id) finish(true);
      }
      const timer = setTimeout(() => finish(false, Error('角色加载超时')), 12000);
      cancel = () => finish(false);
      pet.addEventListener('load', ready);
      pet.addEventListener('avatar-fallback', ready);
      try {
        if (pack) {
          if (!pack.layers?.face || !pack.rig) throw Error('角色包缺少脸部图层或绑定信息');
          window.BotAvatar.define(id, pack);
        }
        if (pet.getAttribute('rig') !== id) pet.setAttribute('rig', id);
        else if (!pack && !wasSuspended) pet.reset();
        if (wasSuspended) {
          woke = true;
          pet.setSuspended?.(false);
          if (!settled && !pet.loading && !pet.tex) pet.reset?.();
        }
      } catch (err) { finish(false, err); }
    });
  }

  async function select(id) {
    const turn = ++revision;
    cancel?.();
    try {
      if (id === current && loaded.has(id) && pet.rigName === id) return true;
      let pack;
      if (!loaded.has(id)) {
        if (bridge?.loadPack) pack = JSON.parse(bridge.loadPack(id) || 'null');
        else pack = await fetch('vendor/avatars/' + encodeURIComponent(id) + '.json').then(r => r.json());
        if (turn !== revision) return false;
        if (!pack) throw Error('找不到角色包');
      }
      const frame = show(id, pack);
      loaded.delete(id);
      loaded.add(id);
      while (loaded.size > 3) {
        const old = [...loaded].find(key => key !== current && key !== id);
        loaded.delete(old);
        window.BotAvatar.undefine(old);
      }
      if (!await frame || turn !== revision) return false;
      current = id;
      return true;
    } catch (error) {
      if (turn !== revision) return false;
      loaded.delete(id);
      if (current && pet.rigName !== current) pet.setAttribute('rig', current);
      if (current !== id) window.BotAvatar.undefine(id);
      throw error;
    }
  }
  return { select, invalidate: id => loaded.delete(id) };
};