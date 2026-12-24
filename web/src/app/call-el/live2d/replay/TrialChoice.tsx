import { TRIAL_BUTTON } from "../trialStyles";

interface Props<Value extends string> {
  labels: Record<Value, string>;
  value: Value;
  onChange: (value: Value) => void;
}

export const TrialChoice = <Value extends string>({
  labels,
  value,
  onChange,
}: Props<Value>) =>
  (Object.keys(labels) as Value[]).map((key) => (
    <button
      key={key}
      type="button"
      aria-pressed={key === value}
      onClick={() => onChange(key)}
      className={TRIAL_BUTTON}
    >
      {labels[key]}
    </button>
  ));
