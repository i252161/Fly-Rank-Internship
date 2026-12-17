"use client";

import { useId, useState, type FormEvent } from "react";
import { INPUT_MAX, INPUT_MIN } from "@/lib/schema";
import { SAMPLE_LOAD } from "@/lib/prompt";

interface Props {
  onSubmit: (text: string) => void;
  loading: boolean;
}

export function LoadForm({ onSubmit, loading }: Props) {
  const [text, setText] = useState("");
  const [touchedError, setTouchedError] = useState<string | null>(null);
  const ids = { field: useId(), hint: useId(), error: useId(), count: useId() };

  const length = text.trim().length;
  const tooLong = text.length > INPUT_MAX;

  function validate(value: string): string | null {
    const t = value.trim();
    if (t.length === 0) return "Paste a broker email or rate confirmation first.";
    if (t.length < INPUT_MIN) return `That's too short — paste at least ${INPUT_MIN} characters of load details.`;
    if (value.length > INPUT_MAX) return `That's too long — keep it under ${INPUT_MAX.toLocaleString()} characters.`;
    return null;
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const err = validate(text);
    setTouchedError(err);
    if (err) {
      document.getElementById(ids.field)?.focus();
      return;
    }
    onSubmit(text.trim());
  }

  const describedBy = [ids.hint, ids.count, touchedError ? ids.error : null].filter(Boolean).join(" ");

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={loading} className="card">
      <label htmlFor={ids.field} className="label">
        Load details
      </label>
      <p id={ids.hint} className="hint">
        Paste a broker email, load board post or rate confirmation text.
      </p>
      <textarea
        id={ids.field}
        name="load"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (touchedError) setTouchedError(validate(e.target.value));
        }}
        rows={12}
        aria-describedby={describedBy}
        aria-invalid={touchedError ? true : undefined}
        disabled={loading}
        spellCheck={false}
        placeholder="Load #: …  Pickup: …  Delivery: …  Rate: $…"
      />
      <div className="form-meta">
        <span id={ids.count} className={tooLong ? "count count--over" : "count"}>
          {text.length.toLocaleString()} / {INPUT_MAX.toLocaleString()} characters
        </span>
      </div>
      {touchedError && (
        <p id={ids.error} className="field-error" role="alert">
          {touchedError}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="btn btn--primary" disabled={loading}>
          {loading ? "Checking load…" : "Check load"}
        </button>
        <button
          type="button"
          className="btn btn--secondary"
          disabled={loading}
          onClick={() => {
            setText(SAMPLE_LOAD);
            setTouchedError(null);
          }}
        >
          Use sample load
        </button>
        {length > 0 && (
          <button
            type="button"
            className="btn btn--ghost"
            disabled={loading}
            onClick={() => {
              setText("");
              setTouchedError(null);
              document.getElementById(ids.field)?.focus();
            }}
          >
            Clear
          </button>
        )}
      </div>
    </form>
  );
}
