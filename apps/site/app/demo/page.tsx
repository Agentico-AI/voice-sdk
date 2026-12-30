"use client";

import Link from "next/link";
import { STATUSES, money, useDemo, type Status } from "./store";

export default function Board() {
  const { projects, setStatus, settings } = useDemo();
  return (
    <>
      <div className="d-head">
        <div>
          <h1>Board</h1>
          <p className="muted">{projects.length} projects. Change a status by voice: &ldquo;set the status of Summer campaign to doing&rdquo;.</p>
        </div>
        <Link className="btn primary" href="/demo/new">
          New project
        </Link>
      </div>
      <div className="d-board">
        {STATUSES.map((s, i) => {
          const list = projects.filter((p) => p.status === s);
          return (
            <section key={s} className="d-col" aria-labelledby={`col-${i}`}>
              <h2 id={`col-${i}`}>
                {s} <span className="muted num">{list.length}</span>
              </h2>
              {list.length === 0 ? <p className="muted d-empty">Nothing here yet.</p> : null}
              {list.map((p) => (
                <article key={p.id} className="d-card" data-testid={`project-${p.name}`}>
                  <h3>{p.name}</h3>
                  <p className="muted">{p.client}</p>
                  <p className="d-meta">
                    <span className="num">{money(p.budget, settings.currency)}</span>
                    <span className="d-pill" data-priority={p.priority}>
                      {p.priority}
                    </span>
                  </p>
                  {p.tasks.length ? <p className="muted d-tasks">{p.tasks.length} tasks</p> : null}
                  <label className="d-status">
                    <span className="sr-only">Status of {p.name}</span>
                    <select className="select" value={p.status} onChange={(e) => setStatus(p.id, e.target.value as Status)} aria-label={`Status of ${p.name}`}>
                      {STATUSES.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </label>
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
