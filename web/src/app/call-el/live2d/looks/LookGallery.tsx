import { useState } from "react";
import { Live2DCanvas } from "~/components/live2d/Live2DCanvas";
import { currentCallTheme } from "../callTheme";
import { TRIAL_BUTTON } from "../trialStyles";
import { LOOK_GROUPS } from "./looks";

const wholeBodyCamera = () => ({ zoom: 1, panX: 0, panY: 0 });

export const LookGallery = () => {
  const { character, cameraFor } = currentCallTheme();
  const [look, setLook] = useState(LOOK_GROUPS[0].looks[0]);
  const [talking, setTalking] = useState(false);
  const [wholeBody, setWholeBody] = useState(false);

  return (
    <main className="flex h-full flex-col">
      <div className="@container-size grid min-h-0 flex-1 items-end justify-items-center bg-linear-to-b from-(--teal-50) to-(--teal-200)">
        <Live2DCanvas
          character={character}
          motion={look.motion}
          expression={look.expression}
          talking={talking}
          voice={null}
          gaze="front"
          label="ねっぷちゃん"
          cameraFor={wholeBody ? wholeBodyCamera : cameraFor}
          fallback={<p role="alert">ねっぷちゃんを表示できませんでした。</p>}
          className="size-[min(100cqw,100cqh)]"
        />
      </div>
      <div className="max-h-2/5 space-y-3 overflow-y-auto bg-(--paper-0) p-3 text-(length:--fs-sm) text-(--fg-2)">
        <div className="flex gap-4 px-2">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={talking}
              onChange={(event) => setTalking(event.target.checked)}
            />
            話しながら
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={wholeBody}
              onChange={(event) => setWholeBody(event.target.checked)}
            />
            全身
          </label>
        </div>
        {LOOK_GROUPS.map(({ title, looks }) => (
          <fieldset key={title} className="flex flex-wrap">
            <legend className="px-2 font-bold text-(--fg-1)">{title}</legend>
            {looks.map((choice) => (
              <button
                key={choice.label}
                type="button"
                aria-pressed={choice === look}
                onClick={() => setLook(choice)}
                className={TRIAL_BUTTON}
              >
                {choice.label}
              </button>
            ))}
          </fieldset>
        ))}
      </div>
    </main>
  );
};
