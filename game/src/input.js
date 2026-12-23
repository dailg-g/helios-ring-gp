import { getHudButtons } from './hudRenderer.js';

export function bindRaceInput(canvas, readRace, action, unlock) {
  const held=new Set();
  const drive=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space'];
  const commands={
    Enter:'play', NumpadEnter:'play', KeyR:'restart', KeyM:'mute', KeyP:'pause',
    Escape:'pause', KeyE:'item', KeyK:'item', KeyC:'pilot', KeyT:'track', KeyY:'weather',
    KeyB:'standings',KeyV:'podium',KeyH:'hub'
  };
  let hover=null, use=false;
  function press(command) {
    unlock();
    if (command==='item') {
      if (readRace().phase==='racing' && !readRace().paused) use=true;
    } else {
      if (command==='restart' || command==='play' || command==='hub') use=false;
      action(command);
    }
  }
  window.addEventListener('keydown',event=>{
    const {code}=event;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (!drive.includes(code) && !commands[code]) return;
    event.preventDefault();
    if (event.repeat) return;
    if (commands[code]) press(commands[code]);
    else held.add(code);
  });
  window.addEventListener('keyup',event=>held.delete(event.code));
  function loseFocus() {
    held.clear();
    use=false;
    action('blur');
  }
  window.addEventListener('blur',loseFocus);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) loseFocus(); });
  function hit(event) {
    const bounds=canvas.getBoundingClientRect();
    const x=(event.clientX-bounds.left)*1280/bounds.width;
    const y=(event.clientY-bounds.top)*720/bounds.height;
    for (const [id,[left,top,w,h]] of Object.entries(getHudButtons(readRace()))) {
      if (x>=left && y>=top && x<=left+w && y<=top+h) return id;
    }
    return null;
  }
  function highlight(id) {
    if (hover===id) return;
    hover=id;
    canvas.style.cursor=id?'pointer':'default';
    action('hover');
  }
  canvas.addEventListener('pointermove',event=>highlight(hit(event)));
  canvas.addEventListener('pointerleave',()=>highlight(null));
  canvas.addEventListener('click',event=>{
    canvas.focus({preventScroll:true});
    const id=hit(event);
    if (id) press(id);
    highlight(hit(event));
  });
  return {
    get hover(){ return hover; },
    sample() {
      const down=(...keys)=>keys.some(key=>held.has(key));
      const controls={
        gas:down('KeyW','ArrowUp'), brake:down('KeyS','ArrowDown'),
        steer:Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft')),
        drift:down('ShiftLeft','ShiftRight','Space'), use
      };
      use=false;
      return controls;
    }
  };
}
