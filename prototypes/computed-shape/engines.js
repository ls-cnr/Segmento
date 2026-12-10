// Decoding of the string produced by __runEncoded (see cases.js).
const FIELDS = {
  path: ['d', 'fill', 'stroke', 'width', 'dash', 'opacity'],
  rect: ['x', 'y', 'w', 'h', 'r', 'fill', 'stroke', 'width', 'dash', 'opacity'],
  ellipse: ['cx', 'cy', 'rx', 'ry', 'fill', 'stroke', 'width', 'dash', 'opacity'],
  text: ['x', 'y', 'text', 'size', 'anchor', 'baseline', 'bold', 'italic', 'rotate', 'fill'],
};
const NUM = new Set(['x', 'y', 'w', 'h', 'r', 'cx', 'cy', 'rx', 'ry', 'width', 'opacity', 'size', 'rotate']);
export function decode(all) {
  const [items, labels, magnets] = all.split('\x1e');
  const list = (s) => !s ? [] : s.split('\n').map(line => {
    const v = line.split('\x1f'), k = v[0], f = FIELDS[k], p = { k };
    for (let i = 0; i < f.length; i++) { const x = v[i + 1]; if (x !== '' && x !== undefined) p[f[i]] = NUM.has(f[i]) ? +x : x === 'true' ? true : x === 'false' ? false : x; }
    return p;
  });
  return { items: list(items), labels: list(labels), magnets: !magnets ? [] : magnets.split('\n').map(l => { const [x, y] = l.split('\x1f'); return { x: +x, y: +y }; }) };
}

// Phase 0 — two adapters with the same interface:
//   await init(measure)            measure(text, size) → width in points (JavaScript side)
//   run(src, input, limits)        → { ok, value | error, ms }
import { PRELUDE } from './cases.js';

const now = () => performance.now();

/* ---------- wasmoon: Lua 5.4 compiled to WebAssembly ---------- */
export function wasmoonEngine() {
  let engine, run, runEnc, deadline = Infinity;
  return {
    name: 'wasmoon',
    async init(measure) {
      const factory = new window.wasmoon.LuaFactory('node_modules/wasmoon/dist/glue.wasm');
      engine = await factory.createEngine({ openStandardLibs: true, injectObjects: false, enableProxy: false, traceAllocations: true });
      engine.global.set('__measure', (t, s) => measure(t, s));
      engine.global.set('__expired', () => now() > deadline);
      engine.doStringSync(PRELUDE);
      run = engine.global.get('__run'); runEnc = engine.global.get('__runEncoded');
    },
    run(src, input, limits) {
      const g = engine.global, t0 = now();
      g.setMemoryMax(limits.memory ? g.getMemoryUsed() + limits.memory : undefined);
      deadline = t0 + limits.ms;
      try {
        const args = [src, input.w, input.h, input.props, input.data, input.seed, input.lang];
        const value = limits.encoded ? decode(runEnc(...args)) : run(...args);
        return { ok: true, value, ms: now() - t0 };
      } catch (e) {
        return { ok: false, error: String(e && e.message || e), ms: now() - t0 };
      } finally {
        deadline = Infinity; g.setMemoryMax(undefined);
      }
    },
    memoryUsed: () => engine.global.getMemoryUsed(),
  };
}

/* ---------- Fengari: Lua 5.3 written in JavaScript ---------- */
export function fengariEngine() {
  const F = window.fengari, { lua, lauxlib, lualib } = F, S = F.to_luastring;
  let L, deadline = Infinity;
  const push = (v) => {
    if (v === null || v === undefined) lua.lua_pushnil(L);
    else if (typeof v === 'number') lua.lua_pushnumber(L, v);
    else if (typeof v === 'boolean') lua.lua_pushboolean(L, v);
    else if (typeof v === 'string') lua.lua_pushstring(L, S(v));
    else if (Array.isArray(v)) { lua.lua_createtable(L, v.length, 0); v.forEach((x, i) => { push(x); lua.lua_rawseti(L, -2, i + 1); }); }
    else { lua.lua_createtable(L, 0, 0); for (const k in v) { push(v[k]); lua.lua_setfield(L, -2, S(k)); } }
  };
  const toJs = (idx) => {
    idx = lua.lua_absindex(L, idx);
    switch (lua.lua_type(L, idx)) {
      case lua.LUA_TNUMBER: return lua.lua_tonumber(L, idx);
      case lua.LUA_TSTRING: return lua.lua_tojsstring(L, idx);
      case lua.LUA_TBOOLEAN: return lua.lua_toboolean(L, idx);
      case lua.LUA_TTABLE: {
        const n = lua.lua_rawlen(L, idx);
        if (n > 0) { const a = new Array(n); for (let i = 1; i <= n; i++) { lua.lua_rawgeti(L, idx, i); a[i - 1] = toJs(-1); lua.lua_pop(L, 1); } return a; }
        const o = {};
        lua.lua_pushnil(L);
        while (lua.lua_next(L, idx)) {
          const k = lua.lua_type(L, -2) === lua.LUA_TSTRING ? lua.lua_tojsstring(L, -2) : String(lua.lua_tonumber(L, -2));
          o[k] = toJs(-1); lua.lua_pop(L, 1);
        }
        return o;
      }
      default: return null;
    }
  };
  return {
    name: 'fengari',
    async init(measure) {
      L = lauxlib.luaL_newstate(); lualib.luaL_openlibs(L);
      lua.lua_pushjsfunction(L, (L) => { lua.lua_pushnumber(L, measure(lua.lua_tojsstring(L, 1), lua.lua_tonumber(L, 2))); return 1; });
      lua.lua_setglobal(L, S('__measure'));
      lua.lua_pushjsfunction(L, (L) => { lua.lua_pushboolean(L, now() > deadline); return 1; });
      lua.lua_setglobal(L, S('__expired'));
      if (lauxlib.luaL_dostring(L, S(PRELUDE)) !== lua.LUA_OK) throw new Error(lua.lua_tojsstring(L, -1));
    },
    run(src, input, limits) {
      const t0 = now(), top = lua.lua_gettop(L); deadline = t0 + limits.ms;
      try {
        lua.lua_getglobal(L, S(limits.encoded ? '__runEncoded' : '__run'));
        [src, input.w, input.h, input.props, input.data, input.seed, input.lang].forEach(push);
        const status = lua.lua_pcall(L, 7, 1, 0);
        if (status !== lua.LUA_OK) return { ok: false, error: lua.lua_tojsstring(L, -1), ms: now() - t0 };
        const value = limits.encoded ? decode(lua.lua_tojsstring(L, -1)) : toJs(-1);
        return { ok: true, value, ms: now() - t0 };
      } catch (e) {
        return { ok: false, error: 'host: ' + String(e && e.message || e), ms: now() - t0 };
      } finally {
        deadline = Infinity; lua.lua_settop(L, top);
      }
    },
    memoryUsed: () => null,
  };
}
