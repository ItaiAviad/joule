type BackHandler = () => void;

interface Entry {
  id: number;
  fn: BackHandler;
}

let nextId = 1;
const stack: Entry[] = [];

export function pushBackHandler(fn: BackHandler): () => void {
  const id = nextId++;
  stack.push({ id, fn });
  return () => {
    const idx = stack.findIndex((e) => e.id === id);
    if (idx !== -1) stack.splice(idx, 1);
  };
}

export function handleBackStack(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top.fn();
  return true;
}
