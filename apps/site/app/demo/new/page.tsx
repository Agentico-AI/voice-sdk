"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { PRIORITIES, makeTasks, money, useDemo, type Priority } from "../store";

export default function NewProject() {
  const id = useId();
  const router = useRouter();
  const { clients, addProject, settings } = useDemo();
  const [name, setName] = useState("");
  const [client, setClient] = useState(clients[0]?.name ?? "");
  const [budget, setBudget] = useState(10000);
  const [priority, setPriority] = useState<Priority>("Normal");
  const [brief, setBrief] = useState("");
  const [tasks, setTasks] = useState<string[]>([]);
  const [error, setError] = useState<string>();

  const create = () => {
    if (!name.trim()) {
      setError("Give the project a name first.");
      return;
    }
    addProject({ name: name.trim(), client, budget, priority, status: "To do", tasks });
    router.push("/demo");
  };

  return (
    <>
      <div className="d-head">
        <div>
          <h1>New project</h1>
          <p className="muted">Try: &ldquo;Type Winter menu into project name, set the budget to 15000, choose high and click Generate task list.&rdquo;</p>
        </div>
      </div>
      <form className="d-form panel" onSubmit={(e) => e.preventDefault()} aria-labelledby={`${id}-h`}>
        <h2 id={`${id}-h`} className="sr-only">
          Project details
        </h2>
        <div className="mini-grid">
          <div className="field">
            <label htmlFor={`${id}-name`}>Project name</label>
            <input id={`${id}-name`} className="input" value={name} onChange={(e) => (setName(e.target.value), setError(undefined))} placeholder="Winter menu" autoComplete="off" aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} />
            {error ? (
              <p id={`${id}-err`} className="d-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor={`${id}-client`}>Client</label>
            <select id={`${id}-client`} className="select" value={client} onChange={(e) => setClient(e.target.value)}>
              {clients.map((c) => (
                <option key={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="lbl-row">
              <label htmlFor={`${id}-budget`}>Budget</label>
              <span className="muted num" aria-hidden="true">
                {money(budget, settings.currency)}
              </span>
            </div>
            <input id={`${id}-budget`} className="range" type="range" min={1000} max={50000} step={1000} value={budget} aria-valuetext={money(budget, settings.currency)} onChange={(e) => setBudget(Number(e.target.value))} />
            <div className="ticks" aria-hidden="true">
              <span>{money(1000, settings.currency)}</span>
              <span>{money(50000, settings.currency)}</span>
            </div>
          </div>
          <fieldset className="field d-radios">
            <legend className="lbl">Priority</legend>
            <div className="row">
              {PRIORITIES.map((p) => (
                <label key={p} className="check">
                  <input type="radio" name={`${id}-priority`} value={p} checked={priority === p} onChange={() => setPriority(p)} /> {p}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="field">
          <label htmlFor={`${id}-brief`}>Brief</label>
          <textarea id={`${id}-brief`} className="textarea" value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="New winter menu, photos and a bookings page" />
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={() => setTasks(makeTasks(name.trim(), priority, brief))}>
            {tasks.length ? "Generate again" : "Generate task list"}
          </button>
          <button type="button" className="btn primary" onClick={create}>
            Create project
          </button>
        </div>
        <section className="result" data-ready={tasks.length > 0} aria-live="polite" aria-label="Task list" data-testid="tasks">
          {tasks.length === 0 ? (
            <span className="muted">No tasks yet. Generate a list from the brief (made up in your browser, no AI).</span>
          ) : (
            <>
              <strong>{tasks.length} tasks</strong>
              <ol className="d-list">
                {tasks.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ol>
            </>
          )}
        </section>
      </form>
    </>
  );
}
