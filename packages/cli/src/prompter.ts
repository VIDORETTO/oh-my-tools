import * as clack from "@clack/prompts";
import { OmtError } from "@oh-my-tools/core";
import type { Writable } from "./run.ts";

export interface PromptOption<T> {
  value: T;
  label: string;
  hint?: string;
}

/**
 * Every question `omt init` asks goes through this interface, so tests can script the answers.
 * Each question carries its recommended answer (`initial`), which is what pressing Enter keeps.
 */
export interface Prompter {
  /** Text shown between questions (explanations, warnings, results). */
  note(message: string): void;
  confirm(question: { message: string; initial: boolean }): Promise<boolean>;
  select<T extends string>(question: { message: string; options: readonly PromptOption<T>[]; initial: T }): Promise<T>;
  multiselect<T extends string>(question: { message: string; options: readonly PromptOption<T>[]; initial: readonly T[] }): Promise<T[]>;
  text(question: { message: string; initial: string; placeholder?: string }): Promise<string>;
  done(message: string): void;
}

function cancelled(): OmtError {
  return new OmtError("invalid_input", "Setup cancelled. Nothing was changed; run `omt init` again when you are ready.");
}

function answer<T>(value: T | symbol): T {
  if (clack.isCancel(value)) throw cancelled();
  return value as T;
}

/** The interactive terminal prompter (`@clack/prompts`). */
export function clackPrompter(): Prompter {
  return {
    note: (message) => clack.log.message(message),
    confirm: async (q) => answer<boolean>(await clack.confirm({ message: q.message, initialValue: q.initial })),
    select: async <T extends string>(q: { message: string; options: readonly PromptOption<T>[]; initial: T }) =>
      answer<T>(await clack.select<T>({ message: q.message, options: q.options.map((o) => ({ ...o })) as never, initialValue: q.initial })),
    multiselect: async <T extends string>(q: { message: string; options: readonly PromptOption<T>[]; initial: readonly T[] }) =>
      answer<T[]>(await clack.multiselect<T>({ message: q.message, options: q.options.map((o) => ({ ...o })) as never, initialValues: q.initial, required: false })),
    text: async (q) =>
      answer<string>(await clack.text({ message: q.message, initialValue: q.initial, ...(q.placeholder === undefined ? {} : { placeholder: q.placeholder }) })),
    done: (message) => clack.outro(message),
  };
}

function describe(options: readonly PromptOption<string>[], values: readonly string[]): string {
  const labels = options.filter((o) => values.includes(o.value)).map((o) => o.label);
  return labels.length === 0 ? "none" : labels.join(", ");
}

/** `omt init --yes`: accepts every recommended answer and prints what it chose. */
export function defaultsPrompter(out: Writable): Prompter {
  return {
    note: (message) => out.write(`${message}\n`),
    confirm: async (q) => (out.write(`${q.message} ${q.initial ? "yes" : "no"}\n`), q.initial),
    select: async (q) => (out.write(`${q.message} ${describe(q.options, [q.initial])}\n`), q.initial),
    multiselect: async (q) => (out.write(`${q.message} ${describe(q.options, q.initial)}\n`), [...q.initial]),
    text: async (q) => (out.write(`${q.message} ${q.initial === "" ? "(none)" : q.initial}\n`), q.initial),
    done: (message) => out.write(`${message}\n`),
  };
}

/** One scripted answer; `DEFAULT` keeps the recommended answer, as pressing Enter would. */
export const DEFAULT = Symbol("default");
export type ScriptedAnswer = boolean | string | readonly string[] | typeof DEFAULT;

export interface ScriptedPrompter extends Prompter {
  /** Everything the user would have seen, in order: notes, questions with their options and initial answer. */
  readonly transcript: string[];
  /** The questions asked, with what each offered as recommended. */
  readonly questions: { kind: string; message: string; options?: string[]; initial: unknown }[];
}

/** For tests: answers in order; throws when the flow asks more questions than scripted. */
export function scriptedPrompter(answers: readonly ScriptedAnswer[]): ScriptedPrompter {
  const queue = [...answers];
  const transcript: string[] = [];
  const questions: ScriptedPrompter["questions"] = [];
  function next<T>(kind: string, message: string, initial: T, options?: readonly PromptOption<string>[]): T {
    const labels = options?.map((o) => `${o.label}${o.hint ? ` (${o.hint})` : ""}`);
    questions.push({ kind, message, initial, ...(labels ? { options: labels } : {}) });
    transcript.push(message, ...(labels ?? []));
    if (queue.length === 0) throw new Error(`unscripted question: ${message}`);
    const value = queue.shift();
    return (value === DEFAULT ? initial : value) as T;
  }
  return {
    transcript,
    questions,
    note: (message) => void transcript.push(message),
    confirm: async (q) => next("confirm", q.message, q.initial),
    select: async (q) => next("select", q.message, q.initial, q.options),
    multiselect: async (q) => next("multiselect", q.message, [...q.initial], q.options),
    text: async (q) => next("text", q.message, q.initial),
    done: (message) => void transcript.push(message),
  };
}
