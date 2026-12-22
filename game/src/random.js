export function createRng(seed = 1) {
  let state = seed >>> 0;
  return function nextUnitFloat() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
