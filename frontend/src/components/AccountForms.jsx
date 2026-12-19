import { useState } from "react";
import { KeyRound, User } from "lucide-react";

import { changeMyPassword, updateMyName } from "../api/api";
import { queryClient } from "../api/queries";
import Alert from "./ui/Alert";
import TactileButton from "./ui/TactileButton";
import TextField from "./ui/TextField";

// Same as the backend, which has the final say
const MIN_PASSWORD = 8;

// The fields go in `children`. onSave() resolves when it worked.
function AccountForm({ onSave, onCancel, saveLabel, children }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      await onSave();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-md space-y-4 pb-2 pt-1">
      {children}
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <TactileButton variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </TactileButton>
        <TactileButton type="submit" loading={saving}>
          {saving ? "Saving..." : saveLabel}
        </TactileButton>
      </div>
    </form>
  );
}

export function NameForm({ user, onDone, onCancel }) {
  const [name, setName] = useState(user.name);

  async function save() {
    if (!name.trim()) {
      throw new Error("Please enter your name.");
    }

    queryClient.setQueryData(["me"], await updateMyName(name));
    onDone("Your name has been changed.");
  }

  return (
    <AccountForm onSave={save} onCancel={onCancel} saveLabel="Save name">
      <TextField
        id="account-name"
        label="Your name"
        icon={User}
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={150}
        autoComplete="name"
        autoFocus
      />
    </AccountForm>
  );
}

export function PasswordForm({ user, onDone, onCancel }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");

  async function save() {
    if (!current) {
      throw new Error("Please enter your current password.");
    }

    if (next.length < MIN_PASSWORD) {
      throw new Error(`The new password needs at least ${MIN_PASSWORD} characters.`);
    }

    if (next !== again) {
      throw new Error("The two new passwords are not the same.");
    }

    await changeMyPassword(current, next);
    onDone("Your password has been changed. Use the new one the next time you sign in.");
  }

  return (
    <AccountForm onSave={save} onCancel={onCancel} saveLabel="Change password">
      {/* So a password manager knows which account this is */}
      <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
      <TextField
        id="current-password"
        label="Current password"
        icon={KeyRound}
        type="password"
        value={current}
        onChange={(event) => setCurrent(event.target.value)}
        autoComplete="current-password"
        autoFocus
      />
      <TextField
        id="new-password"
        label="New password"
        icon={KeyRound}
        type="password"
        value={next}
        onChange={(event) => setNext(event.target.value)}
        maxLength={256}
        autoComplete="new-password"
        hint={`At least ${MIN_PASSWORD} characters.`}
      />
      <TextField
        id="new-password-again"
        label="New password again"
        icon={KeyRound}
        type="password"
        value={again}
        onChange={(event) => setAgain(event.target.value)}
        maxLength={256}
        autoComplete="new-password"
      />
    </AccountForm>
  );
}
