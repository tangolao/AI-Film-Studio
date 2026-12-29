import { useState } from "react";
import type { FormEvent } from "react";
import { useUi, type Answer, type Question } from "../../store/useUiStore";
import Modal from "./Modal";

type Props = {
  content: Question;
  answer: (value: Answer | null) => void;
};

function QuestionForm({ content, answer }: Props) {
  const { title, text, actions, input, cancelLabel = "Cancel" } = content;
  const [value, setValue] = useState(input?.value ?? "");
  const canSubmit = !input || value.trim() !== "";

  function submit(event: FormEvent) {
    event.preventDefault();
    // Enter only confirms safe actions.
    const main = actions.find((action) => action.isPrimary);
    if (main && canSubmit) answer({ action: main.id, text: value });
  }

  return (
    <Modal title={title} className="question" onClose={() => answer(null)}>
      <form onSubmit={submit}>
        {text && <p>{text}</p>}
        {input && (
          <label className="form-field">
            {input.label}
            <input
              className="text-field"
              type="text"
              autoComplete="off"
              maxLength={200}
              data-autofocus
              value={value}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="button"
            // The safe choice has the focus when there is no text to enter.
            data-autofocus={input ? undefined : true}
            onClick={() => answer(null)}
          >
            {cancelLabel}
          </button>
          {actions.map(({ id, label, isPrimary, isDanger }) => (
            <button
              key={id}
              type={isPrimary ? "submit" : "button"}
              className={`button ${isPrimary ? "primary" : ""} ${isDanger ? "danger" : ""}`}
              disabled={!canSubmit}
              onClick={
                isPrimary ? undefined : () => answer({ action: id, text: value })
              }
            >
              {label}
            </button>
          ))}
        </div>
      </form>
    </Modal>
  );
}

export default function QuestionDialog() {
  const question = useUi((state) => state.question);
  return question && <QuestionForm key={question.content.title} {...question} />;
}
