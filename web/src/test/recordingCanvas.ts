interface Call {
  name: string;
  args: unknown[];
  /** 直前の save() より後に掛けた拡大率 */
  scale: [number, number];
  alpha: number;
}

export type RecordingContext = ReturnType<typeof createRecordingContext>;

/** 描画命令を順に覚える 2D コンテキスト。jsdom には canvas の描画が無い */
export const createRecordingContext = () => {
  const calls: Call[] = [];
  let state = { alpha: 1, scale: [1, 1] as [number, number] };
  const saved: (typeof state)[] = [];
  const set: Record<string, unknown> = {};
  const gradient = { addColorStop: () => undefined };
  const methods: Record<string, (...args: never[]) => unknown> = {
    save: () => {
      saved.push(state);
      state = { alpha: state.alpha, scale: [1, 1] };
    },
    restore: () => {
      state = saved.pop() ?? state;
    },
    scale: (x: number, y: number) => {
      state.scale = [state.scale[0] * x, state.scale[1] * y];
    },
    createRadialGradient: () => gradient,
    createLinearGradient: () => gradient,
    // どの画素も塗られている絵として読ませる
    getImageData: (_x: number, _y: number, width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4).fill(255),
    }),
  };
  return new Proxy(
    { calls },
    {
      get: (target, key) => {
        if (key === "calls") return target.calls;
        const name = String(key);
        if (name === "globalAlpha") return state.alpha;
        if (name in set) return set[name];
        return (...args: never[]) => {
          const { alpha, scale } = state;
          calls.push({ name, args, alpha, scale: [...scale] });
          return methods[name]?.(...args);
        };
      },
      set: (_, key, value) => {
        if (key === "globalAlpha") state.alpha = value;
        else set[String(key)] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D & { calls: Call[] };
};
