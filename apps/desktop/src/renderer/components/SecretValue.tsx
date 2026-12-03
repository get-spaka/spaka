// A masked field and its Save, for a secret's value (Q558): in the website's
// Secrets and in a plugin's page (Q661).
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { t } from "../lib/strings";
import { Push } from "../settings/ui";
import { Tip } from "./ui/tip";

/** A masked field and its Save, for a secret's value: what is typed is shown only on demand. */
export function SecretValue({
  name,
  onSave,
  onCancel,
}: {
  name: string;
  onSave: (value: string) => void;
  onCancel?: () => void;
}) {
  const s = t.secrets;
  const [value, setValue] = useState("");
  const [shown, setShown] = useState(false);
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSave(value);
      }}
    >
      <span className="flex w-44 items-center rounded-md border border-input bg-card pr-1 focus-within:border-ring">
        <input
          type={shown ? "text" : "password"}
          data-testid="secret-value-field"
          aria-label={name}
          placeholder={s.valuePlaceholder}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="min-w-0 flex-1 bg-transparent px-2 py-1 font-mono text-[12px] outline-none"
        />
        <Tip text={shown ? s.hide : s.show}>
          <button
            type="button"
            aria-label={shown ? s.hide : s.show}
            onClick={() => setShown((v) => !v)}
            className="text-muted-foreground hover:text-foreground"
          >
            {shown ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </button>
        </Tip>
      </span>
      {onCancel && (
        <Push tip={s.cancel} onClick={onCancel}>
          {s.cancel}
        </Push>
      )}
      <Push type="submit" primary testid="secret-save" tip={s.save} disabled={!value.trim()}>
        {s.save}
      </Push>
    </form>
  );
}
