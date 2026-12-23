interface Call {
  name: string;
  args: unknown[];
  alpha: number;
}

/** 描画命令を順に覚える 2D コンテキスト。jsdom には canvas の描画が無い */
export const createRecordingContext = () => {
  const calls: Call[] = [];
  let state = { alpha: 1 };
  const saved: (typeof state)[] = [];
  const set: Record<string, unknown> = {};
  const methods: Record<string, (...args: never[]) => unknown> = {
    save: () => {
      saved.push(state);
      state = { ...state };
    },
    restore: () => {
      state = saved.pop() ?? state;
    },
    createRadialGradient: () => ({ addColorStop: () => undefined }),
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
          calls.push({ name, args, alpha: state.alpha });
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
