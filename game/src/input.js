// Senja Soccer — keyboard + mouse input, translated into world coordinates.
// Arrow keys / WASD move, Space (hold) charges a shot, X passes, Shift sprints,
// mouse click passes or shoots towards the click, P pauses, R restarts, Enter starts.
export function createInput(canvas, toWorld) {
  const keys = new Set();
  const state = {
    active: false, // true once the player has started the match
    mx: 0,
    my: 0,
    sprint: false,
    shoot: false,
    shootReleased: false,
    pass: false,
    passX: 0,
    passY: 0,
    click: false,
    clickX: 0,
    clickY: 0,
    pausePressed: false,
    restartPressed: false,
    startPressed: false,
  };

  const KEYMAP = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
  };

  function recompute() {
    let mx = 0;
    let my = 0;
    if (keys.has('up')) my -= 1;
    if (keys.has('down')) my += 1;
    if (keys.has('left')) mx -= 1;
    if (keys.has('right')) mx += 1;
    const len = Math.hypot(mx, my) || 1;
    state.mx = mx / len;
    state.my = my / len;
    state.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    state.shoot = keys.has('Space');
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    if (KEYMAP[e.code]) keys.add(KEYMAP[e.code]);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.add(e.code);
    if (e.code === 'Space') {
      keys.add('Space');
      state.shootReleased = false;
    }
    if (e.code === 'KeyX') {
      state.pass = true;
      const w = toWorld(canvas.width / 2, canvas.height / 2);
      state.passX = w.x;
      state.passY = w.y;
    }
    if (e.code === 'KeyP') state.pausePressed = true;
    if (e.code === 'KeyR') state.restartPressed = true;
    if (e.code === 'Enter') state.startPressed = true;
    recompute();
  });

  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.delete(e.code);
    if (e.code === 'Space') {
      keys.delete('Space');
      state.shootReleased = true;
    }
    recompute();
  });

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const w = toWorld(e.clientX - rect.left, e.clientY - rect.top);
    state.click = true;
    state.clickX = w.x;
    state.clickY = w.y;
    state.startPressed = true; // clicking also starts from the title screen
  });

  window.addEventListener('blur', () => {
    keys.clear();
    recompute();
  });

  // One-shot flags are consumed by the game loop each frame.
  state.consume = function consume() {
    const out = {
      active: state.active,
      mx: state.mx,
      my: state.my,
      sprint: state.sprint,
      shoot: state.shoot,
      shootReleased: state.shootReleased,
      pass: state.pass,
      passX: state.passX,
      passY: state.passY,
      click: state.click,
      clickX: state.clickX,
      clickY: state.clickY,
      pausePressed: state.pausePressed,
      restartPressed: state.restartPressed,
      startPressed: state.startPressed,
    };
    state.shootReleased = false;
    state.pass = false;
    state.click = false;
    state.pausePressed = false;
    state.restartPressed = false;
    state.startPressed = false;
    return out;
  };

  return state;
}
