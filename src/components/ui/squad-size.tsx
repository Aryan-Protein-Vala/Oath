"use client";
import { useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";

export function SquadSize({
  size,
  invited,
  onChange,
}: {
  size: number;
  invited: number;
  onChange: (value: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(String(size));
  const min = Math.max(3, invited + 1);
  const count = Number(draft);
  const valid = /^\d+$/.test(draft) && count >= min && count <= 100;
  function step(delta: number) {
    setDraft(String(Math.min(100, Math.max(min, (count || size) + delta))));
  }
  return (
    <div className="size-picker">
      <div>
        <b>Squad size</b>
        <p>Includes you · {size - invited - 1} invites left</p>
      </div>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setDraft(String(size));
          dialog.current?.showModal();
        }}
      >
        {size} players · Edit
      </button>
      <dialog ref={dialog} aria-labelledby="size-title">
        <form
          method="dialog"
          onSubmit={(e) => {
            if (!valid) {
              e.preventDefault();
              return;
            }
            onChange(count);
          }}
        >
          <header>
            <h2 id="size-title">Squad size</h2>
            <button
              type="button"
              aria-label="Close squad size"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </header>
          <p id="size-help">
            {min}–100 players, including you.
            {min > 3 && " Remove invites first to go smaller."}
          </p>
          <div className="counter">
            <button
              type="button"
              aria-label="Decrease players"
              disabled={count <= min}
              onClick={() => step(-1)}
            >
              <Minus />
            </button>
            <input
              aria-label="Number of players"
              aria-describedby="size-help"
              autoFocus
              inputMode="numeric"
              value={draft}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setDraft(e.target.value)}
              aria-invalid={!valid}
            />
            <button
              type="button"
              aria-label="Increase players"
              disabled={count >= 100}
              onClick={() => step(1)}
            >
              <Plus />
            </button>
          </div>
          <button disabled={!valid} className="save-size">
            {valid ? "Set squad size" : "Enter a valid size"}
          </button>
        </form>
      </dialog>
    </div>
  );
}
