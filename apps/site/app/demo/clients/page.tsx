"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useId, useState } from "react";
import { INDUSTRIES, useDemo } from "../store";

export default function Clients() {
  const id = useId();
  const { clients, projects, addClient, removeClient } = useDemo();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState<(typeof INDUSTRIES)[number]>("Hospitality");

  const add = () => {
    if (!name.trim()) return;
    addClient({ name: name.trim(), industry });
    setName("");
    setOpen(false);
  };

  return (
    <>
      <div className="d-head">
        <div>
          <h1>Clients</h1>
          <p className="muted">Try: &ldquo;Add client Noosa Bakery&rdquo;. Deleting a client always asks first.</p>
        </div>
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger asChild>
            <button type="button" className="btn primary">
              Add client
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="d-overlay" />
            <Dialog.Content className="d-dialog panel" aria-describedby={`${id}-desc`}>
              <Dialog.Title>Add client</Dialog.Title>
              <Dialog.Description id={`${id}-desc`} className="note">
                Pretend data, kept in this tab. Use a made-up name.
              </Dialog.Description>
              <form
                className="d-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  add();
                }}
              >
                <div className="field">
                  <label htmlFor={`${id}-name`}>Client name</label>
                  <input id={`${id}-name`} className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
                </div>
                <div className="field">
                  <label htmlFor={`${id}-industry`}>Industry</label>
                  <select id={`${id}-industry`} className="select" value={industry} onChange={(e) => setIndustry(e.target.value as (typeof INDUSTRIES)[number])}>
                    {INDUSTRIES.map((i) => (
                      <option key={i}>{i}</option>
                    ))}
                  </select>
                </div>
                <div className="row">
                  <button type="submit" className="btn primary" disabled={!name.trim()}>
                    Add
                  </button>
                  <Dialog.Close asChild>
                    <button type="button" className="btn">
                      Cancel
                    </button>
                  </Dialog.Close>
                </div>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
      <div className="prose" style={{ maxWidth: "none" }}>
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Clients</caption>
            <thead>
              <tr>
                <th scope="col">Client</th>
                <th scope="col">Industry</th>
                <th scope="col">Projects</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id} data-testid={`client-${c.name}`}>
                  <td>
                    <strong>{c.name}</strong>
                  </td>
                  <td>{c.industry}</td>
                  <td className="num">{projects.filter((p) => p.client === c.name).length}</td>
                  <td style={{ textAlign: "right" }}>
                    <button type="button" className="btn small danger" onClick={() => removeClient(c.id)} aria-label={`Delete ${c.name}`}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {clients.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted">
                    No clients. Add one, or reset the demo in Settings.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
