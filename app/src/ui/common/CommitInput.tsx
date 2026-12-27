import controls from './controls.module.css';

interface CommitInputProps {
  label: string;
  value: string;
  required?: boolean;
  onCommit: (value: string) => void;
}

/** A box that saves when she leaves it or presses Enter. A required one goes back if left blank. */
export function CommitInput({ label, value, required = false, onCommit }: CommitInputProps) {
  return (
    <input
      // Starts again from the new value if it is changed elsewhere.
      key={value}
      className={controls.input}
      aria-label={label}
      placeholder={label}
      defaultValue={value}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
      onBlur={(event) => {
        const text = event.currentTarget.value.trim();
        if (required && !text) event.currentTarget.value = value;
        else if (text !== value) onCommit(text);
      }}
    />
  );
}
