// Hover and direct navigation share one in-flight compile per view. Retain
// only a bounded set of completed keys across resizes and comparison modes.
export function createViewPrograms(renderer, onReady) {
  const ready=new Set(), pending=new Map();
  function remember(key) {
    if(ready.size>=64) ready.delete(ready.values().next().value);
    ready.add(key);
  }

  function prepare(key, compile, primeBindings) {
    if(ready.has(key)) return false;
    if(pending.has(key)) return true;
    const programs=new Set();
    for(const material of compile()) {
      // A two-sided material can use two programs. Snapshot handles before
      // a later camera changes the active program on this shared material.
      const variants=renderer.properties.get(material).programs;
      if(variants) for(const program of variants.values()) programs.add(program);
    }
    function waiting() {
      for(const program of programs) {
        if(!program.isReady()) continue;
        if(primeBindings) program.getUniforms();
        programs.delete(program);
      }
      return programs.size>0;
    }
    function poll() {
      if(pending.get(key)!==programs) return;
      if(waiting()) {
        setTimeout(poll,10);
        return;
      }
      pending.delete(key);
      remember(key);
      onReady(key);
    }
    if(!waiting()) {
      remember(key);
      return false;
    }
    pending.set(key,programs);
    setTimeout(poll,10);
    return true;
  }

  return {
    prepare,
    has:key=>ready.has(key)||pending.has(key),
    get pending() { return pending.size>0; },
    clear() { ready.clear(); pending.clear(); },
  };
}
