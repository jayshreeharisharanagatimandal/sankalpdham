"use client";

import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent } from "react";
import { matchEarlier, rememberWord, wordChoices } from "@/lib/gujarati/typing";
import { useI18n } from "@/lib/i18n/client";

/* ─── On/off, shared by every box and remembered on this computer ─── */

const STORAGE_KEY = "sankalpdham-gu-typing";
/** Phones have their own Gujarati keyboard, so this is only offered with a mouse or touchpad. */
const COMPUTER = "(hover: hover) and (pointer: fine)";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  const media = window.matchMedia(COMPUTER);
  listeners.add(listener);
  media.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", listener);
  };
}

type Setting = "phone" | "unset" | "on" | "off";
function readSetting(): Setting {
  if (!window.matchMedia(COMPUTER).matches) return "phone";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "on" || saved === "off" ? saved : "unset";
  } catch {
    return "unset";
  }
}

function saveSetting(on: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Storage is blocked; the choice just is not kept.
  }
  listeners.forEach((listener) => listener());
}

/* ─── The box ────────────────────────────────────────────────── */

type Word = { start: number; text: string };
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "list"> & {
  value: string;
  onChange: (value: string) => void;
  /** Earlier entries to offer while typing. */
  suggestions?: string[];
  listId?: string;
};

const NONE: string[] = [];

/**
 * Text box that turns English letters into Gujarati as you type: Space or Enter takes the
 * highlighted word, the arrow keys or a click choose another one.
 */
export function GujaratiInput({ value, onChange, suggestions = NONE, listId, className = "", ...rest }: Props) {
  const { t, lang } = useI18n();
  const setting = useSyncExternalStore<Setting>(subscribe, readSetting, () => "phone");
  const available = setting !== "phone";
  const on = setting === "on" || (setting === "unset" && lang === "gu");

  const inputRef = useRef<HTMLInputElement | null>(null);
  const caretRef = useRef<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [word, setWord] = useState<Word | null>(null);
  const [picked, setPicked] = useState(0);
  const [closed, setClosed] = useState(false);
  const popupId = useId();

  const choices = on && word ? wordChoices(word.text, suggestions) : NONE;
  const earlier = on && focused ? matchEarlier(value, suggestions) : NONE;
  const options = [...choices, ...earlier];
  const showOptions = on && focused && !closed && options.length > 0;
  // Without a word being typed nothing is highlighted, so Enter still saves the form.
  const active = word ? picked : picked - 1;

  // After replacing a word, put the cursor behind it.
  useLayoutEffect(() => {
    if (caretRef.current === null) return;
    inputRef.current?.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  });

  // The choices sit in one row; keep the highlighted one in sight.
  useLayoutEffect(() => {
    if (showOptions && active >= 0) document.getElementById(`${popupId}-${active}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active, popupId, showOptions]);

  function reset() {
    setWord(null);
    setPicked(0);
  }

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const next = e.target.value;
    const event = e.nativeEvent as InputEvent;
    setClosed(false);
    setPicked(0);
    if (!on || event.isComposing) {
      setWord(null);
      onChange(next);
      return;
    }

    const caret = e.target.selectionStart ?? next.length;
    const letters = /[A-Za-z]+$/.exec(next.slice(0, caret))?.[0] ?? "";
    const typedLetter = event.inputType === "insertText" && /^[A-Za-z]$/.test(event.data ?? "");
    const deleting = Boolean(word) && event.inputType?.startsWith("delete");
    if (letters && (typedLetter || deleting)) {
      setWord({ start: caret - letters.length, text: letters });
      onChange(next);
      return;
    }

    // A space, comma or full stop finishes the word.
    const end = word ? word.start + word.text.length : 0;
    if (word && event.inputType === "insertText" && caret === end + 1 && next.slice(word.start, end) === word.text) {
      const chosen = options[active] ?? word.text;
      if (active >= choices.length) {
        pickEarlier(chosen);
        return;
      }
      if (picked > 0) rememberWord(word.text, chosen);
      caretRef.current = word.start + chosen.length + 1;
      setWord(null);
      onChange(next.slice(0, word.start) + chosen + next.slice(end));
      return;
    }
    setWord(null);
    onChange(next);
  }

  function pickWord(chosen: string, remember: boolean) {
    if (!word) return;
    if (remember) rememberWord(word.text, chosen);
    caretRef.current = word.start + chosen.length;
    reset();
    onChange(value.slice(0, word.start) + chosen + value.slice(word.start + word.text.length));
  }

  /** Take the highlighted spelling without waiting for a space. */
  function finishWord() {
    if (word) pickWord(choices[active] ?? choices[0], false);
  }

  function pickEarlier(name: string) {
    caretRef.current = name.length;
    reset();
    setClosed(true);
    onChange(name);
  }

  function pick(index: number, remember: boolean) {
    if (index < choices.length) pickWord(options[index], remember);
    else pickEarlier(options[index]);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    // Moving away from a half-typed word finishes it.
    if (word && ["Home", "End", "ArrowLeft", "ArrowRight"].includes(e.key) && !e.shiftKey) {
      e.preventDefault();
      finishWord();
      if (e.key === "Home") caretRef.current = 0;
      return;
    }
    if (!showOptions) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const count = options.length + (word ? 0 : 1);
      setPicked((n) => (n + (e.key === "ArrowDown" ? 1 : count - 1)) % count);
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      pick(active, picked > 0);
    } else if (e.key === "Escape") {
      // Keep the English letters and close only this list, not the whole form.
      e.preventDefault();
      e.stopPropagation();
      reset();
      setClosed(true);
    }
  }

  function handleBlur() {
    setFocused(false);
    setClosed(false);
    finishWord();
    caretRef.current = null;
  }

  const useNativeList = !on && suggestions.length > 0 && listId;

  return (
    <span className="s-gu">
      <span className="s-gu-box">
        <input
          {...rest}
          aria-activedescendant={showOptions && active >= 0 ? `${popupId}-${active}` : undefined}
          aria-autocomplete={on ? "list" : undefined}
          aria-controls={showOptions ? popupId : undefined}
          aria-expanded={on ? showOptions : undefined}
          className={`${className}${available ? " s-gu-input" : ""}`}
          list={useNativeList ? listId : undefined}
          onBlur={handleBlur}
          onChange={handleChange}
          onFocus={() => setFocused(true)}
          onKeyDown={handleKeyDown}
          onMouseDown={finishWord}
          ref={inputRef}
          role={on ? "combobox" : undefined}
          spellCheck={on ? false : undefined}
          value={value}
        />
        {useNativeList && (
          <datalist id={listId}>
            {suggestions.map((name) => <option key={name} value={name} />)}
          </datalist>
        )}
        {available && (
          <button
            aria-label={t(on ? "gujaratiTypingOn" : "gujaratiTypingOff")}
            aria-pressed={on}
            className={`s-gu-toggle${on ? " on" : ""}`}
            onClick={() => {
              reset();
              saveSetting(!on);
              inputRef.current?.focus();
            }}
            onMouseDown={(e) => e.preventDefault()}
            title={t(on ? "gujaratiTypingOn" : "gujaratiTypingOff")}
            type="button"
          >
            {on ? "ગુ" : "EN"}
          </button>
        )}
      </span>
      {on && available && (
        // Always takes the same room, so nothing is covered and nothing jumps while typing.
        <span className="s-gu-strip">
          {showOptions ? (
            // Keeps the cursor in the box while clicking a choice.
            <span className="s-gu-options" id={popupId} onMouseDown={(e) => e.preventDefault()} role="listbox">
              {options.map((option, i) => (
                <button
                  aria-selected={i === active}
                  className={`s-gu-option${i === active ? " active" : ""}${i >= choices.length ? " s-gu-earlier" : ""}`}
                  id={`${popupId}-${i}`}
                  key={`${i}-${option}`}
                  onClick={(e) => {
                    e.preventDefault();
                    pick(i, true);
                  }}
                  role="option"
                  tabIndex={-1}
                  title={i >= choices.length ? t("usedBefore") : undefined}
                  type="button"
                >
                  {option}
                </button>
              ))}
            </span>
          ) : (
            <span className="s-gu-hint">{t("gujaratiTypingHint")}</span>
          )}
        </span>
      )}
    </span>
  );
}
